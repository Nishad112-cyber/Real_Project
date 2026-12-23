
const express = require("express");

const {
    getDashboardStats,
    getAllLeads,
    assignLeadManually,
     approveFinalLead,
     getFinalSubmissions,
     deleteLead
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


router.delete(
    "/leads/:id",
    protect,
    adminOnly,
    deleteLead
);

module.exports = router;
