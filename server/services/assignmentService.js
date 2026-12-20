
const User = require("../models/User");
const Lead = require("../models/Lead");

// Admin manually assigns a lead to a worker
const assignLeadToWorker = async (leadId, workerId,adminNotes = "") => {

    // Check whether selected worker exists
    const worker = await User.findOne({
        _id: workerId,
        role: "worker"
    });

    if (!worker) {
        throw new Error("Invalid worker selected");
    }

    // Find the lead
    const lead = await Lead.findById(leadId);

    if (!lead) {
        throw new Error("Lead not found");
    }

    // Only unassigned leads can be assigned
    if (lead.workflowStatus !== "Unassigned" || lead.assignedTo) {
        throw new Error("Only unassigned leads can be assigned");
    }

    // Assign lead to selected worker
    lead.assignedTo = worker._id;
    lead.workflowStatus = "Assigned";
    lead.adminNotes = adminNotes.trim();

    await lead.save();

    return lead;
};

module.exports = {
    assignLeadToWorker
};
