
const express = require("express");
const router = express.Router();
const crypto = require("crypto");

const Lead = require("../models/Lead");
const { syncLeadToSheet } = require("../services/sheetService");

// Meta webhook GET verification
router.get("/", (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (
        mode === "subscribe" &&
        token === process.env.WHATSAPP_VERIFY_TOKEN
    ) {
        return res.status(200).send(challenge);
    }

    return res.sendStatus(403);
});

// Verify Meta webhook signature
function verifyMetaSignature(req) {
    try {
        const signature = req.headers["x-hub-signature-256"];

        if (!signature || !req.rawBody || !process.env.META_APP_SECRET) {
            return false;
        }

        const expectedSignature =
            "sha256=" +
            crypto
                .createHmac("sha256", process.env.META_APP_SECRET)
                .update(req.rawBody)
                .digest("hex");

        const received = Buffer.from(signature);
        const expected = Buffer.from(expectedSignature);

        return (
            received.length === expected.length &&
            crypto.timingSafeEqual(received, expected)
        );
    } catch (error) {
        console.error("Meta signature verification error:", error.message);
        return false;
    }
}

// Save incoming Meta WhatsApp messages
async function handleMetaWebhook(req, res) {
    // Respond quickly to Meta after signature verification
    if (!verifyMetaSignature(req)) {
        return res.status(401).json({
            success: false,
            message: "Invalid Meta webhook signature"
        });
    }

    const payload = req.body;

    if (payload.object !== "whatsapp_business_account") {
        return res.sendStatus(404);
    }

    // Acknowledge webhook before database processing
    res.sendStatus(200);

    try {
        for (const entry of payload.entry || []) {
            for (const change of entry.changes || []) {
                if (change.field !== "messages") continue;

                const value = change.value || {};
                const messages = value.messages || [];
                const contacts = value.contacts || [];

                for (const message of messages) {
                    if (!message.id || !message.from) continue;

                    // Only process text messages for now
                    if (
                        message.type !== "text" ||
                        !message.text?.body?.trim()
                    ) {
                        console.log(
                            "Non-text WhatsApp message skipped:",
                            message.type
                        );
                        continue;
                    }

                    const digits = message.from.replace(/\D/g, "");

                    if (!/^[0-9]{10,15}$/.test(digits)) {
                        console.log("Invalid WhatsApp number:", message.from);
                        continue;
                    }

                    const phone = `+${digits}`;

                    const contact = contacts.find(
                        item => item.wa_id === message.from
                    );

                    const customerName =
                        contact?.profile?.name || "";

                    const messageText = message.text.body.trim();

                    // Prevent duplicate Meta webhook delivery
                    const existingMessage = await Lead.findOne({
                        metaMessageId: message.id
                    });

                    if (existingMessage) {
                        console.log("Duplicate Meta message skipped:", message.id);
                        continue;
                    }

                    // Prevent duplicate leads for existing phone numbers
                    const existingLead = await Lead.findOne({
                        phone: { $in: [phone, digits] }
                    });

                    if (existingLead) {
                        console.log("Existing WhatsApp lead skipped:", phone);
                        continue;
                    }

                    const newLead = await Lead.create({
                        phone,
                        customerName,
                        firstMessage: messageText,
                        metaMessageId: message.id,
                        source: "WhatsApp",
                        workflowStatus: "Unassigned"
                    });

                    try {
                        await syncLeadToSheet(newLead);
                        console.log("Google Sheet synced:", phone);
                    } catch (sheetError) {
                        console.error(
                            "Google Sheet Sync Error:",
                            sheetError.message
                        );
                    }

                    console.log("Meta WhatsApp lead saved:", phone);
                }
            }
        }
    } catch (error) {
        console.error("Meta WhatsApp Processing Error:", error);
    }
}

// POST webhook: Meta + existing MacroDroid
router.post("/", async (req, res) => {
    // Meta webhook requests
    if (req.headers["x-hub-signature-256"]) {
        return handleMetaWebhook(req, res);
    }

    // Existing MacroDroid receiver preserved
        // Existing MacroDroid receiver preserved (UPDATED FOR REAL WHATSAPP NOTIFICATIONS)
    try {
        const secret = req.headers["x-macro-token"];

        if (
            !process.env.WHATSAPP_MACRO_TOKEN ||
            secret !== process.env.WHATSAPP_MACRO_TOKEN
        ) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized request"
            });
        }

        const { phone: rawPhone, message, customerName } = req.body;

        console.log("MacroDroid Payload:", req.body);

        // Spaces, '+', '-', ya '~Name' hata kar sirf digits nikalein
        const digitsOnly = String(rawPhone || "").replace(/\D/g, "");

        if (digitsOnly.length < 10 || digitsOnly.length > 15) {
            return res.status(400).json({
                success: false,
                message: "Valid phone number is required"
            });
        }

        // Standard format mein rakhein (e.g., +919876543210)
        const cleanPhone = digitsOnly.length === 10 ? `+91${digitsOnly}` : `+${digitsOnly}`;

        if (!message || !String(message).trim()) {
            return res.status(400).json({
                success: false,
                message: "Message is required"
            });
        }

        // Duplicate check (+91 ke saath aur bina +91 ke dono check karega)
        const last10 = digitsOnly.slice(-10);
        const existingLead = await Lead.findOne({
            phone: { $regex: `${last10}$` }
        });

        if (existingLead) {
            return res.status(200).json({
                success: true,
                duplicate: true,
                message: "Lead already exists"
            });
        }

        const newLead = await Lead.create({
            phone: cleanPhone,
            customerName: customerName || "",
            firstMessage: String(message).trim(),
            source: "WhatsApp",
            workflowStatus: "Unassigned"
        });

        try {
            await syncLeadToSheet(newLead);
        } catch (sheetError) {
            console.error(
                "WhatsApp Google Sheet Sync Error:",
                sheetError.message
            );
        }

        return res.status(201).json({
            success: true,
            message: "WhatsApp lead saved successfully",
            leadId: newLead._id
        });

    } catch (error) {
        console.error("WhatsApp API Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }

});

module.exports = router;
