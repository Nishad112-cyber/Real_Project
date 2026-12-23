const bcrypt = require("bcryptjs");
const { assignLeadToWorker } = require("../services/assignmentService");
const User = require("../models/User");
const Lead = require("../models/Lead");

const {
    syncApprovedLeadToSheet
} = require("../services/sheetService");

// Admin Dashboard Statistics
const getDashboardStats = async (req, res) => {
    try {
        const totalLeads = await Lead.countDocuments();

        const finalLeads = await Lead.countDocuments({
            workflowStatus: "Approved"
        });

        const pendingLeads = await Lead.countDocuments({
            workflowStatus: "Final Submitted"
        });

        // Performance period: day, week, month or all
        const allowedPeriods = ["day", "week", "month"];

        const period = allowedPeriods.includes(req.query.period)
            ? req.query.period
            : "all";

        let dateFilter = {};

        if (period !== "all") {
            // Indian Standard Time (IST)
            const IST_OFFSET = 330;
            const nowIST = new Date(Date.now() + IST_OFFSET * 60 * 1000);

            let startIST;

            if (period === "day") {
                startIST = new Date(Date.UTC(
                    nowIST.getUTCFullYear(),
                    nowIST.getUTCMonth(),
                    nowIST.getUTCDate()
                ));
            }

            if (period === "week") {
                const day = nowIST.getUTCDay();
                const difference = (day + 6) % 7;

                startIST = new Date(Date.UTC(
                    nowIST.getUTCFullYear(),
                    nowIST.getUTCMonth(),
                    nowIST.getUTCDate() - difference
                ));
            }

            if (period === "month") {
                startIST = new Date(Date.UTC(
                    nowIST.getUTCFullYear(),
                    nowIST.getUTCMonth(),
                    1
                ));
            }

            const startDate = new Date(
                startIST.getTime() - IST_OFFSET * 60 * 1000
            );

            dateFilter = {
                receivedAt: {
                    $gte: startDate,
                    $lte: new Date()
                }
            };
        }

        const workers = await User.find({
            role: "worker"
        }).select("name email isBlocked");

        const workerStats = await Promise.all(
            workers.map(async (worker) => {
                const workerQuery = {
                    assignedTo: worker._id,
                    ...dateFilter
                };

                const total = await Lead.countDocuments(workerQuery);

                const final = await Lead.countDocuments({
                    ...workerQuery,
                    workflowStatus: "Approved"
                });

                const pending = await Lead.countDocuments({
                    ...workerQuery,
                    workflowStatus: "Final Submitted"
                });

                const remaining = total - final - pending;

                const conversionRate = total > 0
                    ? Number(((final / total) * 100).toFixed(1))
                    : 0;

                return {
                    workerId: worker._id,
                    name: worker.name,
                    email: worker.email,
                    isBlocked: Boolean(worker.isBlocked),
                    totalLeads: total,
                    finalLeads: final,
                    pendingLeads: pending,
                    remainingLeads: remaining,
                    conversionRate
                };
            })
        );

        res.status(200).json({
            success: true,
            dashboard: {
                totalLeads,
                finalLeads,
                pendingLeads,
                totalWorkers: workers.length,
                performancePeriod: period,
                workerStats
            }
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

const getAllLeads = async (req, res) => {
    try {
        const leads = await Lead.find()
            .populate("assignedTo", "name email")
            .sort({ receivedAt: -1 });

        res.status(200).json({
            success: true,
            totalLeads: leads.length,
            leads
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Get all leads waiting for Admin approval
const getFinalSubmissions = async (req, res) => {
    try {
        const leads = await Lead.find({
            workflowStatus: "Final Submitted"
        })
            .populate("assignedTo", "name email")
            .sort({ submittedAt: -1 });

        res.status(200).json({
            success: true,
            count: leads.length,
            leads
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const assignLeadManually = async (req, res) => {
    try {
        const { workerId, adminNotes = "" } = req.body;
        const { id } = req.params;

        if (!workerId) {
            return res.status(400).json({
                message: "Please select a worker"
            });
        }

        const assignedLead = await assignLeadToWorker(
            id,
            workerId,
            adminNotes
        );

        const leadWithWorker = await Lead.findById(
            assignedLead._id
        ).populate("assignedTo", "name email");

        res.status(200).json({
            success: true,
            message: "Lead assigned successfully",
            lead: leadWithWorker
        });

    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

const approveFinalLead = async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id);

        if (!lead) {
            return res.status(404).json({
                message: "Lead not found"
            });
        }

        // Allow first-time approval or retry for an approved but unsynced lead
        const isNewApproval =
            lead.workflowStatus === "Final Submitted";

        const needsSync =
            lead.workflowStatus === "Approved" &&
            !lead.finalSheetSyncedAt;

        if (!isNewApproval && !needsSync) {
            return res.status(400).json({
                message: "This lead is not waiting for approval or Sheet sync"
            });
        }

        // Apply Admin edits only during first approval
        if (isNewApproval) {
            const {
                customerName,
                phone,
                address,
                finalDetails,
                price
            } = req.body;

            if (customerName !== undefined) {
                lead.customerName = customerName;
            }

            if (phone !== undefined) {
                lead.phone = phone;
            }

            if (address !== undefined) {
                lead.workerSubmission.address = {
                    ...(lead.workerSubmission.address || {}),
                    ...address
                };
            }

            if (finalDetails !== undefined) {
                lead.workerSubmission.finalDetails = finalDetails;
            }

            if (price !== undefined) {
                if (
                    price === null ||
                    price === "" ||
                    !Number.isFinite(Number(price)) ||
                    Number(price) < 0
                ) {
                    return res.status(400).json({
                        message: "Invalid price"
                    });
                }

                lead.workerSubmission.price = Number(price);
            }

            // Approve lead
            lead.workflowStatus = "Approved";
            lead.status = "Final";
            lead.approvedAt = new Date();
            lead.approvedBy = req.user.id;

            await lead.save();
        }

        // Fetch approved lead
        const approvedLead = await Lead.findById(lead._id)
            .populate("assignedTo", "name email")
            .populate("approvedBy", "name email");

        let finalSheetSynced = false;

        try {
            // Sync approved lead to Final Google Sheet
            await syncApprovedLeadToSheet(approvedLead);

            approvedLead.finalSheetSyncedAt = new Date();
            await approvedLead.save();

            finalSheetSynced = true;

        } catch (sheetError) {
            console.error(
                "Final Sheet Sync Error:",
                sheetError.message
            );
        }

        return res.status(200).json({
            success: true,
            message: finalSheetSynced
                ? "Lead approved and synced to Final Sheet"
                : "Lead approved, but Final Sheet sync failed. Retry is possible.",
            finalSheetSynced,
            lead: approvedLead
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Delete lead from CRM database only (Permanent block so it never re-appears)
const deleteLead = async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id);

        if (!lead) {
            return res.status(404).json({
                success: false,
                message: "Lead not found"
            });
        }

        const digits = String(lead.phone || "").replace(/\D/g, "");
        if (digits.length >= 10) {
            const clean10 = digits.slice(-10);
            const SavedContact = require("mongoose").models.SavedContact;
            if (SavedContact) {
                await SavedContact.updateOne(
                    { phone: clean10 },
                    { $set: { phone: clean10, name: lead.customerName || "Deleted Lead" } },
                    { upsert: true }
                );
            }
        }

        await Lead.findByIdAndDelete(req.params.id);

        return res.status(200).json({
            success: true,
            message: "Lead deleted permanently from CRM"
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Admin creates a new worker directly
const createWorker = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required"
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({ email: cleanEmail });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "A user with this email already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newWorker = await User.create({
            name: name.trim(),
            email: cleanEmail,
            password: hashedPassword,
            role: "worker",
            isBlocked: false
        });

        return res.status(201).json({
            success: true,
            message: `Worker ${newWorker.name} created successfully!`
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Admin blocks or unblocks a worker
const toggleBlockWorker = async (req, res) => {
    try {
        const worker = await User.findOne({ _id: req.params.id, role: "worker" });

        if (!worker) {
            return res.status(404).json({
                success: false,
                message: "Worker not found"
            });
        }

        worker.isBlocked = !worker.isBlocked;
        await worker.save();

        return res.status(200).json({
            success: true,
            message: worker.isBlocked
                ? `${worker.name} has been blocked`
                : `${worker.name} has been unblocked`,
            isBlocked: worker.isBlocked
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getDashboardStats,
    getAllLeads,
    assignLeadManually,
    approveFinalLead,
    getFinalSubmissions,
    deleteLead,
    createWorker,
    toggleBlockWorker
};
