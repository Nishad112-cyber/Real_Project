
const Lead = require("../models/Lead");
const { syncLeadToSheet } = require("./sheetService");

// Process incoming WhatsApp message
const processIncomingMessage = async (message) => {
    try {
        // Extract phone number
        const phone = message.from
            .replace("@c.us", "")
            .replace(/\D/g, "");

        const firstMessage = message.body || "";

        if (!phone || !firstMessage.trim()) {
            return null;
        }

        // Check whether lead already exists
        const existingLead = await Lead.findOne({ phone });

        if (existingLead) {
            console.log("Lead already exists:", phone);
            return existingLead;
        }

        // Create new lead without assigning any worker
        const newLead = await Lead.create({
            phone,
            firstMessage,
            source: "WhatsApp",
            workflowStatus: "Unassigned",
            receivedAt: message.timestamp
                ? new Date(message.timestamp * 1000)
                : new Date()
        });

        // Save incoming query to Google Sheet
        await syncLeadToSheet(newLead);

        console.log("New WhatsApp lead saved:", phone);

        return newLead;

    } catch (error) {
        console.error("WhatsApp processing error:", error.message);
        throw error;
    }
};

module.exports = { processIncomingMessage };
