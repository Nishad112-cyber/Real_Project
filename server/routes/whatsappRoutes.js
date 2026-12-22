
const express = require("express");
const router = express.Router();

const Lead = require("../models/Lead");
const { syncLeadToSheet } = require("../services/sheetService");

// Meta webhook verification (existing route preserved)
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

// MacroDroid notification receiver
router.post("/", async (req, res) => {
    try {
        // Security check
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

        const { phone, message, customerName } = req.body;
        console.log("MacroDroid Payload:", req.body);

        if (!phone || !/^\+?[0-9]{10,15}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: "Valid phone number is required"
            });
        }

        if (!message || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message is required"
            });
        }

        // Prevent duplicate leads for the same phone
        const existingLead = await Lead.findOne({ phone });

        if (existingLead) {
            return res.status(200).json({
                success: true,
                duplicate: true,
                message: "Lead already exists"
            });
        }

        const newLead = await Lead.create({
            phone,
            customerName: customerName || "",
            firstMessage: message.trim(),
            source: "WhatsApp",
            workflowStatus: "Unassigned"
        });

        // Sync to Google Sheet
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
