const { syncLeadToSheet } = require("../services/sheetService");
const Lead = require("../models/Lead");



const createManualLead = async (req, res) => {
    try {
        try {
            await Lead.collection.dropIndex("metaMessageId_1");
        } catch (e) {}

        const { phone, firstMessage, customerName } = req.body;

        if (!phone || !/^\+?[0-9]{10,15}$/.test(phone)) {
            return res.status(400).json({
                message: "Please enter a valid phone number"
            });
        }

        const clean10 = String(phone).replace(/\D/g, "").slice(-10);

        const newLead = await Lead.create({
            customerName: customerName || "",
            phone: clean10,
            firstMessage: firstMessage || "",
            metaMessageId: `manual_${Date.now()}_${clean10}`,
            source: "Manual",
            workflowStatus: "Unassigned"
        });

        try {
            await syncLeadToSheet(newLead);
        } catch (sheetError) {
            console.error("Google Sheet Sync Error:", sheetError.message);
        }

        const leadWithWorker = await Lead.findById(newLead._id)
            .populate("assignedTo", "name email");

        res.status(201).json({
            success: true,
            message: "Lead created successfully. Waiting for manual assignment.",
            lead: leadWithWorker
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};




// Get logged-in worker's leads
const getMyLeads = async (req, res) => {
    try {
        const leads = await Lead.find({
            assignedTo: req.user.id
        }).sort({ receivedAt: -1 });

        res.status(200).json({
            success: true,
            totalLeads: leads.length,
            leads
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};



const getMyPerformance = async (req, res) => {
    try {
        const period = req.query.period || "all";

        let startDate = null;
        const now = new Date();

        // Indian Standard Time ke according date filtering
        const istDate = new Date(
            now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
        );

        if (period === "day") {
            startDate = new Date(istDate);
            startDate.setHours(0, 0, 0, 0);
        } else if (period === "week") {
            startDate = new Date(istDate);
            const day = startDate.getDay();
            startDate.setDate(startDate.getDate() - (day === 0 ? 6 : day - 1));
            startDate.setHours(0, 0, 0, 0);
        } else if (period === "month") {
            startDate = new Date(
                istDate.getFullYear(),
                istDate.getMonth(),
                1
            );
        }

        const filter = {
            assignedTo: req.user.id
        };

        if (startDate) {
            filter.receivedAt = { $gte: startDate };
        }

        const leads = await Lead.find(filter);

        const total = leads.length;
        const final = leads.filter(
            lead => lead.workflowStatus === "Approved"
        ).length;

        const pending = leads.filter(
            lead => lead.workflowStatus === "Final Submitted"
        ).length;

        const remaining = total - final - pending;

        const conversionRate = total
            ? Number(((final / total) * 100).toFixed(2))
            : 0;

        res.status(200).json({
            success: true,
            performance: {
                total,
                final,
                pending,
                remaining,
                conversionRate
            }
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};


const updateLead = async (req, res) => {
    try {
        const {
            status,
            review,
            location,
            responseStatuses,
            followUpAt
        } = req.body;

        const lead = await Lead.findOne({
            _id: req.params.id,
            assignedTo: req.user.id
        });

        if (!lead) {
            return res.status(404).json({
                message: "Lead not found"
            });
        }

        if (
            ["Final Submitted", "Approved"].includes(
                lead.workflowStatus
            )
        ) {
            return res.status(400).json({
                message: "This lead has already been submitted"
            });
        }

        if (status === "Final") {
            return res.status(403).json({
                message: "Only Admin can approve a final lead"
            });
        }

        if (status !== undefined && status !== "Pending") {
            return res.status(400).json({
                message: "Invalid lead status"
            });
        }

        if (review !== undefined) {
            lead.review = review;
        }

        if (location !== undefined) {
            lead.location = location;
        }

        if (responseStatuses !== undefined) {
            if (!Array.isArray(responseStatuses)) {
                return res.status(400).json({
                    message: "Response statuses must be an array"
                });
            }

            lead.responseStatuses = responseStatuses;
        }

        if (followUpAt !== undefined) {
            lead.followUpAt = followUpAt || null;
        }

        lead.workflowStatus = "In Progress";

        await lead.save();

        res.status(200).json({
            success: true,
            message: "Lead updated successfully",
            lead
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};




const submitFinalLead = async (req, res) => {
    try {
        const { customerName, workerSubmission, price } = req.body;

        const lead = await Lead.findOne({
            _id: req.params.id,
            assignedTo: req.user.id
        });

        if (!lead) {
            return res.status(404).json({
                message: "Lead not found"
            });
        }

        if (
            ["Final Submitted", "Approved"].includes(
                lead.workflowStatus
            )
        ) {
            return res.status(400).json({
                message: "Lead already submitted"
            });
        }

        // Price optional hai; bharne par hi validation hogi
        if (
            price !== undefined &&
            price !== null &&
            price !== "" &&
            (!Number.isFinite(Number(price)) || Number(price) < 0)
        ) {
            return res.status(400).json({
                message: "Please enter a valid price"
            });
        }

        if (customerName !== undefined) {
            lead.customerName = customerName.trim();
        }

        const submission = workerSubmission || {};
        const submittedPrice =
            price === undefined || price === null || price === ""
                ? undefined
                : Number(price);

        lead.workerSubmission = {
            ...(lead.workerSubmission?.toObject?.() || {}),
            ...submission,
            address: {
                ...(lead.workerSubmission?.address?.toObject?.() || {}),
                ...(submission.address || {})
            },
            finalDetails: submission.finalDetails || "",
            price: submittedPrice
        };

        lead.workflowStatus = "Final Submitted";
        lead.submittedAt = new Date();

        await lead.save();

        res.status(200).json({
            success: true,
            message: "Final details submitted for Admin approval",
            lead
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};



module.exports = {
    createManualLead,
    getMyLeads,
    getMyPerformance,
    updateLead,
    submitFinalLead
};
