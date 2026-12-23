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

// Phone/WhatsApp ke Saved Contacts store karne ke liye (taaki inke messages CRM mein na jayein)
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

        // Phone ke saved contacts ko sync karke ignore list mein daalein
        const savePhoneContacts = async (contacts) => {
            try {
                const ops = [];
                for (const c of contacts) {
                    const raw = c.id || c.jid || "";
                    if (!raw.includes("@s.whatsapp.net")) continue;
                    // Sirf wahi contacts jinka naam phonebook mein save hai (c.name)
                    if (!c.name) continue;
                    const digits = raw.split("@")[0].replace(/\D/g, "");
                    if (digits.length >= 10) {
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
                    console.log(`📒 ${ops.length} Saved Contacts sync ho gaye (inke messages skip honge).`);
                }
            } catch (err) {
                console.error("Contact sync error:", err.message);
            }
        };

        sock.ev.on("contacts.upsert", savePhoneContacts);
        sock.ev.on("contacts.update", savePhoneContacts);

        sock.ev.on("connection.update", async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                latestQR = qr;
                connectionStatus = "Waiting for QR Scan";
                console.log("📲 Naya QR Code ready hai! Browser mein /api/whatsapp/qr khol kar scan karein.");
            }

            if (connection === "close") {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                connectionStatus = "Disconnected";
                console.log("WhatsApp connection closed. Reconnecting:", shouldReconnect);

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

                const candidates = [
                    msg.key.remoteJid,
                    msg.key.remoteJidAlt,
                    msg.key.senderPn,
                    msg.key.participant
                ].filter(Boolean);

                let cleanPhone = "";
                for (const item of candidates) {
                    if (item.includes("@s.whatsapp.net")) {
                        const digits = item.split("@")[0].replace(/\D/g, "");
                        if (digits.length >= 10 && digits.length <= 15) {
                            cleanPhone = digits.slice(-10);
                            break;
                        }
                    }
                }

                if (!cleanPhone) {
                    const fallbackRaw = msg.key.remoteJidAlt || msg.key.senderPn || jid;
                    const fallbackDigits = fallbackRaw.split("@")[0].replace(/\D/g, "");
                    if (fallbackDigits.length >= 10 && fallbackDigits.length <= 15) {
                        cleanPhone = fallbackDigits.slice(-10);
                    }
                }

                if (!cleanPhone) continue;

                const messageText =
                    msg.message.conversation ||
                    msg.message.extendedTextMessage?.text ||
                    msg.message.imageMessage?.caption ||
                    msg.message.videoMessage?.caption ||
                    "New WhatsApp Inquiry";

                try {
                    // 1. Check karein ki kya yeh number phone ke Saved Contacts mein hai?
                    const isSavedContact = await SavedContact.findOne({ phone: cleanPhone });
                    if (isSavedContact) {
                        console.log(`📵 Saved contact skip kiya (${isSavedContact.name}):`, cleanPhone);
                        continue;
                    }

                    // 2. Check karein ki kya yeh number pehle se CRM Leads mein hai?
                    const existingLead = await Lead.findOne({
                        phone: { $regex: `${cleanPhone}$` }
                    });

                    if (existingLead) {
                        console.log("⏭️ Purana CRM lead skip kiya:", cleanPhone);
                        continue;
                    }

                    // 3. Sirf bilkul naye (unsaved) number ko CRM mein save karein
                    const newLead = await Lead.create({
                        phone: cleanPhone,
                        customerName: msg.pushName || "",
                        firstMessage: messageText.trim(),
                        metaMessageId: msg.key.id || `wa_${Date.now()}_${cleanPhone}`,
                        source: "WhatsApp",
                        workflowStatus: "Unassigned"
                    });
                    
                    // Is number ko permanent list mein save karein taaki CRM se delete karne par bhi dobara na aaye
                    await SavedContact.updateOne(
                        { phone: cleanPhone },
                        { $set: { phone: cleanPhone, name: msg.pushName || "Processed Lead" } },
                        { upsert: true }
                    );
                    
                    console.log("🎉 NAYI UNSAVED LEAD SAVE HO GAYI:", cleanPhone, "| First Message:", messageText.trim());

                    try {
                        await syncLeadToSheet(newLead);
                        console.log("📊 Google Sheet Updated!");
                    } catch (sheetErr) {
                        console.error("Sheet Sync Error:", sheetErr.message);
                    }
                } catch (dbErr) {
                    console.error("Database Save Error:", dbErr.message);
                }
            }
        });
    } catch (err) {
        console.error("WhatsApp Listener Error:", err.message);
        setTimeout(startWhatsAppListener, 5000);
    } finally {
        isStarting = false;
    }
}

module.exports = { startWhatsAppListener, getWhatsAppStatus, QRCode };
