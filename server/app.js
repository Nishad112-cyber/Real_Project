const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const leadRoutes = require("./routes/leadRoutes");
const adminRoutes = require("./routes/adminRoutes");
const whatsappRoutes = require("./routes/whatsappRoutes");
const { getWhatsAppStatus, QRCode } = require("./whatsappListener");

const app = express();

// Middleware
app.use(cors());
app.use(express.json({
    verify: (req, res, buf) => {
        req.rawBody = Buffer.from(buf);
    }
}));
app.use(express.urlencoded({ extended: true }));

// Test Route
app.get("/", (req, res) => {
    res.send("myProject Backend is Running!");
});

// Browser se QR Scan karne ka page
app.get("/api/whatsapp/qr", async (req, res) => {
    const { status, qr } = getWhatsAppStatus();
    if (status === "Connected") {
        return res.send("<h2>✅ WhatsApp Business is Already Connected & Live 24/7!</h2>");
    }
    if (!qr) {
        return res.send("<h2>⏳ QR Code generate ho raha hai... 5 second baad page refresh karein.</h2>");
    }
    const qrImageUrl = await QRCode.toDataURL(qr);
    res.send(`
        <div style="text-align:center; font-family:sans-serif; margin-top:40px;">
            <h2>📲 Apne WhatsApp Business -> Linked Devices se Scan Karein</h2>
            <img src="${qrImageUrl}" style="width:280px; height:280px; border:2px solid #25D366; padding:10px; border-radius:12px;" />
            <p>Scan karne ke 5 second baad page refresh karke status check karein.</p>
        </div>
    `);
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/whatsapp/webhook", whatsappRoutes);

module.exports = app;
