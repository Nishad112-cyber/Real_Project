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

// MongoDB mein WhatsApp session keys store karne ka chhota schema (~25 KB total)
const waAuthSchema = new mongoose.Schema({
    _id: String,
    data: String
});
const WAAuth = mongoose.models.WAAuth || mongoose.model("WAAuth", waAuthSchema);

// Custom MongoDB Auth State (Render restart hone par bhi session safe rahega)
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

function getWhatsAppStatus() {
    return { status: connectionStatus, qr: latestQR };
}

async function startWhatsAppListener() {
    try {
        const { state, saveCreds } = await useMongoDBAuthState();

        const sock = makeWASocket({
            auth: state,
            logger: pino({ level: "silent" }),
            printQRInTerminal: false,
            syncFullHistory: false,
            markOnlineOnConnect: false
        });

        sock.ev.on("creds.update", saveCreds);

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
                    setTimeout(startWhatsAppListener, 3000);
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

                const rawId = jid.endsWith("@s.whatsapp.net")
                    ? jid
                    : (msg.key.remoteJidAlt || msg.key.senderPn || jid);

                const digitsOnly = rawId.split("@")[0].replace(/\D/g, "");
                if (digitsOnly.length < 10 || digitsOnly.length > 15) continue;

                // Keval 10-digit mobile number nikalein (bina +91 ke)
                const cleanPhone = digitsOnly.slice(-10);

                // First message text nikalein
                const messageText =
                    msg.message.conversation ||
                    msg.message.extendedTextMessage?.text ||
                    msg.message.imageMessage?.caption ||
                    msg.message.videoMessage?.caption ||
                    "New WhatsApp Inquiry";

                try {
                    // Duplicate check (chahe purana number +91 ke saath save ho ya bina +91 ke)
                    const existingLead = await Lead.findOne({
                        phone: { $regex: `${cleanPhone}$` }
                    });

                    if (existingLead) {
                        console.log("⏭️ Purana number skip kiya:", cleanPhone);
                        continue;
                    }

                    // Keval 10-digit number aur firstMessage save karein
                    const newLead = await Lead.create({
                        phone: cleanPhone,
                        customerName: msg.pushName || "",
                        firstMessage: messageText.trim(),
                        source: "WhatsApp",
                        workflowStatus: "Unassigned"
                    });

                    console.log("🎉 NAYI LEAD CRM MEIN SAVE HO GAYI:", cleanPhone, "| First Message:", messageText.trim());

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
    }
}

module.exports = { startWhatsAppListener, getWhatsAppStatus, QRCode };
