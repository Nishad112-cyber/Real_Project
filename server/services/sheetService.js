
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
        month: "short"
    });
};

// Get next serial number from Sheet
const getNextSerialNumber = async (sheets, spreadsheetId, sheetName) => {
    const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `'${sheetName}'!A:A`
    });

    const rows = response.data.values || [];

    // Row 1 contains headers
    return rows.length;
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

    const serialNumber = await getNextSerialNumber(
        sheets,
        spreadsheetId,
        "Pending"
    );

    const row = [
        serialNumber,
        lead.phone || "",
        lead.firstMessage || "",
       formatSheetDate(lead.receivedAt)
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "'Pending'!A:D",
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: {
            values: [row]
        }
    });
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

    const serialNumber = await getNextSerialNumber(
        sheets,
        spreadsheetId,
        "Final"
    );

    const address = lead.workerSubmission?.address || {};

    const completeAddress = [
        address.village,
        address.postOffice,
        address.district,
        address.state,
        address.pinCode,
        address.landmark
    ].filter(Boolean).join(", ");

    const row = [
        serialNumber,
        lead.customerName || "",
        lead.phone || "",
        lead.workerSubmission?.price ?? "",
        completeAddress,
        formatSheetDate(lead.approvedAt)
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "'Final'!A:F",
        valueInputOption: "USER_ENTERED",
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

