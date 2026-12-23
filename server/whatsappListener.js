const {
    default: makeWASocket,
    DisconnectReason,
    initAuthCreds,
    BufferJSON,
    proto
} = require("@whiskeysockets/baileys");
const mongoose = require("mongoose");
const pino = require("pino");
const QRCode = require("qrcode");

const Lead = require("./models/Lead");
const { syncLeadToSheet } = require("./services/sheetService");

const waAuthSchema = new mongoose.Schema({
    _id: String,
    data: String
});
const WAAuth = mongoose.models.WAAuth || mongoose.model("WAAuth", waAuthSchema);

const savedContactSchema = new mongoose.Schema({
    phone: { type: String, unique: true },
    name: String
});
const SavedContact = mongoose.models.SavedContact || mongoose.model("SavedContact", savedContactSchema);

async function useMongoDBAuthState() {
    const writeData = async (data, id) => {
        const serialized = JSON.stringify(data, BufferJSON.replacer);
        await WAAuth.findByIdAndUpdate(id, { data: serialized }, { upsert: true });
    };

    const readData = async (id) => {
        const doc = await WAAuth.findById(id);
        if (!doc || !doc.data) return null;
        return JSON.parse(doc.data, BufferJSON.reviver);
    };

    const removeData = async (id) => {
        await WAAuth.findByIdAndDelete(id);
    };

    const creds = (await readData("creds")) || initAuthCreds();

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(
                        ids.map(async (id) => {
                            let value = await readData(`${type}-${id}`);
                            if (type === "app-state-sync-key" && value) {
                                value = proto.Message.AppStateSyncKeyData.fromObject(value);
                            }
                            data[id] = value;
                        })
                    );
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const key = `${category}-${id}`;
                            tasks.push(value ? writeData(value, key) : removeData(key));
                        }
                    }
                    await Promise.all(tasks);
                }
            }
        },
        saveCreds: () => writeData(creds, "creds")
    };
}

async function syncWithRetry(lead, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await syncLeadToSheet(lead);
            return true;
        } catch (err) {
            if (attempt < retries) {
                await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
            }
        }
    }
    return false;
}

async function extractCleanPhone(sock, msg) {
    const jid = msg.key.remoteJid || "";
    const candidates = [
        msg.key.remoteJid,
        msg.key.remoteJidAlt,
        msg.key.senderPn,
        msg.key.participant
    ].filter(Boolean);

    for (const item of candidates) {
        if (item.includes("@s.whatsapp.net")) {
            const digits = item.split("@")[0].replace(/\D/g, "");
            if (digits.length >= 10 && digits.length <= 13) {
                return digits.slice(-10);
            }
        }
    }

    if (jid.endsWith("@lid") && sock?.signalRepository?.lidMapping) {
        try {
            const pn = await sock.signalRepository.lidMapping.getPNForLID(jid);
            if (pn) {
                const digits = String(pn).split("@")[0].replace(/\D/g, "");
                if (digits.length >= 10 && digits.length <= 13) {
                    return digits.slice(-10);
                }
            }
        } catch (e) {}
    }

    for (const item of candidates) {
        const digits = item.split("@")[0].replace(/\D/g, "");
        if (digits.length >= 10 && digits.length <= 12) {
            return digits.slice(-10);
        }
    }

    return "";
}

let latestQR = null;
let connectionStatus = "Disconnected";
let activeSock = null;
let isStarting = false;

function getWhatsAppStatus() {
    return { status: connectionStatus, qr: latestQR };
}

async function startWhatsAppListener() {
    if (isStarting) return;
    isStarting = true;

    try {
        try {
            await Lead.collection.dropIndex("metaMessageId_1");
        } catch (idxErr) {}

        if (activeSock) {
            try {
                activeSock.ev.removeAllListeners();
                activeSock.end();
            } catch (e) {}
            activeSock = null;
        }

        const { state, saveCreds } = await useMongoDBAuthState();

        const sock = makeWASocket({
            auth: state,
            logger: pino({ level: "silent" }),
            printQRInTerminal: false,
            syncFullHistory: false,
            markOnlineOnConnect: false
        });

        activeSock = sock;

        sock.ev.on("creds.update", saveCreds);

        const savePhoneContacts = async (contacts) => {
            try {
                const ops = [];
                for (const c of contacts) {
                    const raw = c.id || c.jid || "";
                    if (!raw.includes("@s.whatsapp.net") || !c.name) continue;
                    const digits = raw.split("@")[0].replace(/\D/g, "");
                    if (digits.length >= 10 && digits.length <= 13) {
                        const clean10 = digits.slice(-10);
                        ops.push({
                            updateOne: {
                                filter: { phone: clean10 },
                                update: { $set: { phone: clean10, name: c.name } },
                                upsert: true
                            }
                        });
                    }
                }
                if (ops.length > 0) {
                    await SavedContact.bulkWrite(ops);
                }
            } catch (err) {}
        };

        sock.ev.on("contacts.upsert", savePhoneContacts);
        sock.ev.on("contacts.update", savePhoneContacts);

        sock.ev.on("connection.update", async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                latestQR = qr;
                connectionStatus = "Waiting for QR Scan";
            }

            if (connection === "close") {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                connectionStatus = "Disconnected";

                if (statusCode === DisconnectReason.loggedOut) {
                    await WAAuth.deleteMany({});
                    latestQR = null;
                }

                if (shouldReconnect) {
                    setTimeout(startWhatsAppListener, 5000);
                }
            } else if (connection === "open") {
                latestQR = null;
                connectionStatus = "Connected";
                console.log("✅ WhatsApp Business Cloud Listener Connected (24/7 Live Mode)!");
            }
        });

        sock.ev.on("messages.upsert", async ({ messages }) => {
            for (const msg of messages) {
                if (!msg.message || msg.key.fromMe) continue;
                const jid = msg.key.remoteJid || "";
                if (jid.endsWith("@g.us") || jid === "status@broadcast") continue;

                const cleanPhone = await extractCleanPhone(sock, msg);
                if (!cleanPhone) continue;

                const messageText =
                    msg.message.conversation ||
                    msg.message.extendedTextMessage?.text ||
                    msg.message.imageMessage?.caption ||
                    msg.message.videoMessage?.caption ||
                    msg.message.documentMessage?.caption ||
                    "New WhatsApp Inquiry";

                try {
                    const isBlocked = await SavedContact.findOne({ phone: cleanPhone });
                    if (isBlocked) continue;

                    const existingLead = await Lead.findOne({
                        phone: { $regex: `${cleanPhone}$` }
                    });
                    if (existingLead) continue;

                    const newLead = await Lead.create({
                        phone: cleanPhone,
                        customerName: msg.pushName || "",
                        firstMessage: messageText.trim(),
                        metaMessageId: msg.key.id || `wa_${Date.now()}_${cleanPhone}`,
                        source: "WhatsApp",
                        workflowStatus: "Unassigned"
                    });

                    await SavedContact.updateOne(
                        { phone: cleanPhone },
                        { $set: { phone: cleanPhone, name: msg.pushName || "Processed Lead" } },
                        { upsert: true }
                    );

                    await syncWithRetry(newLead, 3);
                } catch (dbErr) {
                    console.error("WhatsApp Lead Save Error:", dbErr.message);
                }
            }
        });
    } catch (err) {
        setTimeout(startWhatsAppListener, 5000);
    } finally {
        isStarting = false;
    }
}

module.exports = { startWhatsAppListener, getWhatsAppStatus, QRCode };
