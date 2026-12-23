
const { google } = require("googleapis");

const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
});

const getSheetsClient = async () => {
    const client = await auth.getClient();

    return google.sheets({
        version: "v4",
        auth: client
    });
};

// Format date for Google Sheet: 12 Dec
const formatSheetDate = (date) => {
    if (!date) return "";

    return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "2-digit"
});
};

// Incoming leads -> Pending Tab
const syncLeadToSheet = async (lead) => {
    const spreadsheetId =
        process.env.INCOMING_SHEET_ID ||
        process.env.PENDING_SHEET_ID;

    if (!spreadsheetId) {
        throw new Error("Incoming Sheet ID is missing");
    }

    const sheets = await getSheetsClient();

    const row = [
        lead.phone || "",
        lead.firstMessage || "",
        formatSheetDate(lead.receivedAt)
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "'Pending'!A:C",
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: {
            values: [row]
        }
    });
};

// Short Date Formatter: "23 Dec 26" (IST)
const formatShortSheetDate = (dateInput) => {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return "";

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "2-digit"
    }).formatToParts(d);

    const day = parts.find((p) => p.type === "day")?.value || "";
    const month = parts.find((p) => p.type === "month")?.value || "";
    const year = parts.find((p) => p.type === "year")?.value || "";

    return `${day} ${month} ${year}`.trim();
};

// Only Admin-approved leads -> Final Tab
const syncApprovedLeadToSheet = async (lead) => {
    const spreadsheetId = process.env.FINAL_SHEET_ID;

    if (!spreadsheetId) {
        throw new Error("Final Sheet ID is missing");
    }

    if (lead.workflowStatus !== "Approved") {
        throw new Error("Only approved leads can enter Final Sheet");
    }

    if (lead.finalSheetSyncedAt) {
        return;
    }

    const sheets = await getSheetsClient();

    const address = lead.workerSubmission?.address || {};

    // Exact Photo Sequence: Add., Village, Post, Near Landmark, District, State, Pincode
    const addressParts = [
        "Add.",
        address.village ? address.village.trim() : "",
        address.postOffice ? `Post ${address.postOffice.trim()}` : "",
        address.landmark ? `Near ${address.landmark.trim()}` : "",
        address.district ? address.district.trim() : "",
        address.state ? address.state.trim() : "",
        address.pinCode ? address.pinCode.trim() : ""
    ].filter(Boolean);

    const completeAddress = addressParts.join(", ");

    const row = [
        lead.customerName || "",
        lead.phone || "",
        lead.workerSubmission?.price ?? "",
        completeAddress,
        formatShortSheetDate(lead.approvedAt || new Date())
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "'Final'!A:E",
        valueInputOption: "RAW",

        insertDataOption: "INSERT_ROWS",
        requestBody: {
            values: [row]
        }
    });
};


module.exports = {
    syncLeadToSheet,
    syncApprovedLeadToSheet
};
