
const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema(
    {
        // Customer basic details
        customerName: {
            type: String,
            default: ""
        },

        phone: {
            type: String,
            required: true
        },

        metaMessageId: {
    type: String,
    default: null,
    unique: true,
    sparse: true
},

        price: {
    type: Number,
    default: null
},

        firstMessage: {
            type: String,
            default: ""
        },

        adminNotes: {
    type: String,
    default: ""
},

        source: {
            type: String,
            enum: ["WhatsApp", "Manual"],
            default: "Manual"
        },

        // Worker assignment
        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Old status - kept for existing code compatibility
        status: {
            type: String,
            enum: ["Pending", "Final"],
            default: "Pending"
        },

        // New workflow status
        workflowStatus: {
            type: String,
            enum: [
                "Unassigned",
                "Assigned",
                "In Progress",
                "Final Submitted",
                "Approved"
            ],
            default: "Unassigned"
        },

        // Customer response tracking
        responseStatuses: [{
            type: String,
            enum: [
                "Call Back Later",
                "Incoming Call Off",
                "Phone Switched Off",
                "Number Not Reachable",
                "Customer Not Responding",
                "Wrong Number",
                "Customer Interested",
                "Customer Not Interested"
            ]
        }],

        review: {
            type: String,
            default: ""
        },

        followUpAt: {
            type: Date,
            default: null
        },

        // Final details submitted by worker
        workerSubmission: {
            address: {
                village: { type: String, default: "" },
                postOffice: { type: String, default: "" },
                district: { type: String, default: "" },
                state: { type: String, default: "" },
                pinCode: { type: String, default: "" },
                landmark: { type: String, default: "" }
            },

            finalDetails: {
                type: String,
                default: ""
            },

                price: {
              type: Number,
               default: null
  }
        },

        submittedAt: {
            type: Date,
            default: null
        },

        // Admin approval details
        approvedAt: {
            type: Date,
            default: null
        },
        
        finalSheetSyncedAt: {
    type: Date,
    default: null
},           

        approvedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Existing location fields
        location: {
            latitude: {
                type: Number,
                default: null
            },
            longitude: {
                type: Number,
                default: null
            },
            mapsLink: {
                type: String,
                default: ""
            }
        },

        receivedAt: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

const Lead = mongoose.model("Lead", leadSchema);

module.exports = Lead;
