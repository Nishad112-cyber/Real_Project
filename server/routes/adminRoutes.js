const express = require("express");

const {
    getDashboardStats,
    getAllLeads,
    assignLeadManually,
    approveFinalLead,
    getFinalSubmissions,
    deleteLead,
    createWorker,
    toggleBlockWorker,
     deleteWorker
} = require("../controllers/adminController");

const { protect, adminOnly } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/dashboard", protect, adminOnly, getDashboardStats);

router.get("/leads", protect, adminOnly, getAllLeads);

router.get(
    "/final-submissions",
    protect,
    adminOnly,
    getFinalSubmissions
);

// Admin manually assigns a lead to a worker
router.put(
    "/leads/:id/assign",
    protect,
    adminOnly,
    assignLeadManually
);

// Admin approves worker's final submission
router.put(
    "/leads/:id/approve",
    protect,
    adminOnly,
    approveFinalLead
);

// Admin deletes a lead from CRM (Permanent skip)
router.delete(
    "/leads/:id",
    protect,
    adminOnly,
    deleteLead
);

// Admin creates and blocks/unblocks workers
router.post("/workers", protect, adminOnly, createWorker);
router.put("/workers/:id/toggle-block", protect, adminOnly, toggleBlockWorker);

router.delete("/workers/:id", deleteWorker);



module.exports = router;
