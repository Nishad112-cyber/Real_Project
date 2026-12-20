
const express = require("express");

const router = express.Router();

const {
    createManualLead,
    getMyLeads,
    updateLead,
     submitFinalLead
} = require("../controllers/leadController");

const {
    protect,
    adminOnly
} = require("../middleware/authMiddleware");

// Create a new lead (Admin Only)
router.post(
    "/",
    protect,
    adminOnly,
    createManualLead
);

// Get logged-in worker's leads
router.get("/my-leads", protect, getMyLeads);

// Update a lead
router.put("/:id", protect, updateLead);

// Worker submits final details for Admin approval
router.post(
    "/:id/submit-final",
    protect,
    submitFinalLead
);


module.exports = router;
