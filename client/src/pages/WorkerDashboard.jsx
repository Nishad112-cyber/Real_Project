
import "./WorkerDashboard.css";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";

const RESPONSE_OPTIONS = [
    "Call Back Later",
    "Incoming Call Off",
    "Phone Switched Off",
    "Number Not Reachable",
    "Customer Not Responding",
    "Wrong Number",
    "Customer Interested",
    "Customer Not Interested"
];

const INTEREST_RESPONSES = [
    "Customer Interested",
    "Customer Not Interested"
];

const FILTER_OPTIONS = [
    { label: "All Leads", value: "All" },
    { label: "Assigned", value: "Assigned" },
    { label: "In Progress", value: "In Progress" },
    { label: "Final Submitted", value: "Final Submitted" },
    { label: "Approved", value: "Approved" }
];

const EMPTY_ADDRESS = {
    village: "",
    postOffice: "",
    district: "",
    state: "",
    pinCode: "",
    landmark: ""
};

function isLocked(lead) {
    return ["Final Submitted", "Approved"].includes(lead.workflowStatus);
}

function getStatusClass(status) {
    return (status || "Assigned")
        .toLowerCase()
        .replaceAll(" ", "-");
}

function WorkerDashboard() {
    const navigate = useNavigate();

    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [filter, setFilter] = useState("All");
    const [responseFilter, setResponseFilter] = useState("All");
    const [searchTerm, setSearchTerm] = useState("");

    const [savingId, setSavingId] = useState(null);
    const [submittingId, setSubmittingId] = useState(null);
    const [edits, setEdits] = useState({});

    const [performance, setPerformance] = useState(null);
    const [performancePeriod, setPerformancePeriod] = useState("all");

    // Dashboard section toggle states
    const [showOverview, setShowOverview] = useState(false);
    const [showPerformance, setShowPerformance] = useState(false);
    const [showLeads, setShowLeads] = useState(true);

    // Individual form toggle states
    const [openResponseForms, setOpenResponseForms] = useState({});
    const [openSubmissionForms, setOpenSubmissionForms] = useState({});

    const user = JSON.parse(localStorage.getItem("user") || "{}");

    const totalLeads = leads.length;

    const assignedLeads = leads.filter(
        (lead) => lead.workflowStatus === "Assigned"
    ).length;

    const inProgressLeads = leads.filter(
        (lead) => lead.workflowStatus === "In Progress"
    ).length;

    const submittedLeads = leads.filter(
        (lead) =>
            ["Final Submitted", "Approved"].includes(lead.workflowStatus)
    ).length;

    // Search + Workflow + Response Filter
    const filteredLeads = leads.filter((lead) => {

        const search = searchTerm.trim().toLowerCase();

        const matchesSearch = [
            lead.customerName,
            lead.name,
            lead.phone
        ].some((value) =>
            String(value || "").toLowerCase().includes(search)
        );

        if (!matchesSearch) return false;

        if (filter === "All") return true;

        if (filter === "In Progress") {
            if (lead.workflowStatus !== "In Progress") return false;

            if (responseFilter === "All") return true;

            return (lead.responseStatuses || []).slice(-1)[0] === responseFilter;
        }

        return lead.workflowStatus === filter;
    });

    const fetchLeads = async () => {
        try {
            setError("");
            const response = await API.get("/leads/my-leads");
            setLeads(response.data.leads || []);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load your leads."
            );
        } finally {
            setLoading(false);
        }
    };

    const fetchPerformance = async () => {
        try {
            const response = await API.get(
                `/leads/my-performance?period=${performancePeriod}`
            );

            setPerformance(response.data.performance);
        } catch (err) {
            console.error("Unable to load performance:", err);
        }
    };

      useEffect(() => {
        fetchLeads();

        // Har 8 second mein background me nayi leads check hongi (bina server jam kiye)
        const interval = setInterval(() => {
            if (!savingId && !submittingId) {
                fetchLeads();
            }
        }, 8000);

        return () => clearInterval(interval);
    }, [savingId, submittingId]);


    useEffect(() => {
        fetchPerformance();
    }, [performancePeriod]);

    const updateEdit = (leadId, field, value) => {
        setEdits((prev) => ({
            ...prev,
            [leadId]: {
                ...prev[leadId],
                [field]: value
            }
        }));
    };

    const getEdit = (lead, field, fallback = "") => {
        return edits[lead._id]?.[field] ?? fallback;
    };

    const handleSaveResponse = async (lead) => {
        const edit = edits[lead._id] || {};
        const selectedResponse = edit.responseStatus || "";

        if (!selectedResponse) {
            alert("Please select customer response.");
            return;
        }

        const previousResponses = lead.responseStatuses || [];

        const responseStatuses =
            previousResponses[previousResponses.length - 1] === selectedResponse
                ? previousResponses
                : [...previousResponses, selectedResponse];

        const needsDetails = INTEREST_RESPONSES.includes(selectedResponse);

        const requirement = needsDetails
            ? (edit.requirement || "")
            : "";

        const discussion = needsDetails
            ? (edit.review || "")
            : "";

        const review = [
            requirement ? `Requirement: ${requirement}` : "",
            discussion ? `Discussion: ${discussion}` : ""
        ].filter(Boolean).join("\n\n");

        try {
            setSavingId(lead._id);

            const response = await API.put(`/leads/${lead._id}`, {
                responseStatuses,
                followUpAt: needsDetails && edit.followUpAt
                    ? new Date(edit.followUpAt).toISOString()
                    : null,
                review
            });

            setLeads((prev) =>
                prev.map((item) =>
                    item._id === lead._id ? response.data.lead : item
                )
            );

            setEdits((prev) => ({
                ...prev,
                [lead._id]: {}
            }));

            alert("Customer response saved successfully!");
        } catch (err) {
            alert(
                err.response?.data?.message ||
                "Unable to save customer response."
            );
        } finally {
            setSavingId(null);
        }
    };

    const handleFinalSubmit = async (lead) => {
        const edit = edits[lead._id] || {};

        const address = {
            ...EMPTY_ADDRESS,
            ...(edit.address || {})
        };

        const customerName = (edit.customerName || "").trim();
        const finalDetails = (edit.finalDetails || "").trim();
        const pinCode = (address.pinCode || "").trim();

        const price =
            edit.price === "" || edit.price === undefined
                ? null
                : Number(edit.price);

        if (pinCode && !/^\d{6}$/.test(pinCode)) {
            alert("Please enter a valid 6-digit PIN Code.");
            return;
        }

        if (
            price !== null &&
            (!Number.isFinite(price) || price < 0)
        ) {
            alert("Please enter a valid price (zero or more).");
            return;
        }

        try {
            setSubmittingId(lead._id);

            const response = await API.post(
                `/leads/${lead._id}/submit-final`,
                {
                    customerName,
                    workerSubmission: {
                        address,
                        finalDetails
                    },
                    price
                }
            );

            setLeads((prev) =>
                prev.map((item) =>
                    item._id === lead._id ? response.data.lead : item
                )
            );

            setEdits((prev) => ({
                ...prev,
                [lead._id]: {}
            }));

            alert("Final details submitted to Admin for approval!");
        } catch (err) {
            alert(
                err.response?.data?.message ||
                "Unable to submit final details."
            );
        } finally {
            setSubmittingId(null);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/");
    };

    if (loading) {
        return (
            <div className="worker-loading">
                <div className="worker-loader"></div>
                <p>Loading your workspace...</p>
            </div>
        );
    }

    return (
        <div className="worker-dashboard">

            {/* Dashboard Overview Toggle */}
            <section className="worker-overview-section">

                <div style={{
                    display: "flex",
                    gap: "12px",
                    alignItems: "center",
                    marginBottom: showOverview ? "15px" : "0"
                }}>
                    <button
                        type="button"
                        className="worker-refresh"
                        onClick={() => setShowOverview((prev) => !prev)}
                        style={{
                            flex: 1,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center"
                        }}
                    >
                        <span>
                            {showOverview ? "Hide" : "Show"} Dashboard Overview
                        </span>
                        <span>{showOverview ? "▲" : "▼"}</span>
                    </button>

                    <button
                        className="worker-logout"
                        onClick={handleLogout}
                    >
                        Logout
                    </button>
                </div>

                {showOverview && (
                    <>
                        <header className="worker-header">
                            <div>
                                <span className="worker-eyebrow">WORKSPACE</span>
                                <h1>Worker Dashboard</h1>
                                <p>Welcome back, {user.name || "Worker"}</p>
                            </div>
                        </header>

                        <section className="worker-stats">
                            <div className="worker-stat-card">
                                <span>Total Leads</span>
                                <strong>{totalLeads}</strong>
                                <small>All assigned customers</small>
                            </div>

                            <div className="worker-stat-card">
                                <span>New Assigned</span>
                                <strong>{assignedLeads}</strong>
                                <small>Waiting for your action</small>
                            </div>

                            <div className="worker-stat-card">
                                <span>In Progress</span>
                                <strong>{inProgressLeads}</strong>
                                <small>Customer follow-ups</small>
                            </div>

                            <div className="worker-stat-card">
                                <span>Submitted / Approved</span>
                                <strong>{submittedLeads}</strong>
                                <small>Sent for Admin review or approved</small>
                            </div>
                        </section>
                    </>
                )}

            </section>

            {/* Performance Toggle */}
            <section className="worker-performance-section">

                <button
                    type="button"
                    className="worker-refresh"
                    onClick={() => setShowPerformance((prev) => !prev)}
                    style={{
                        width: "100%",
                        marginBottom: showPerformance ? "20px" : "0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center"
                    }}
                >
                    <span>
                        {showPerformance ? "Hide" : "Show"} My Work Performance
                    </span>
                    <span>{showPerformance ? "▲" : "▼"}</span>
                </button>

                {showPerformance && (
                    <>
                        <div className="worker-section-heading">
                            <div>
                                <span className="worker-eyebrow">MY PERFORMANCE</span>
                                <h2>My Work Performance</h2>
                                <p>Track your leads, final submissions and conversion rate.</p>
                            </div>

                            <select
                                value={performancePeriod}
                                onChange={(e) => setPerformancePeriod(e.target.value)}
                            >
                                <option value="all">All Time</option>
                                <option value="day">Today</option>
                                <option value="week">This Week</option>
                                <option value="month">This Month</option>
                            </select>
                        </div>

                        {performance && (
                            <>
                                <div className="worker-performance-grid">

                                    <div className="worker-performance-card">
                                        <span>Total Leads</span>
                                        <strong>{performance.total}</strong>
                                    </div>

                                    <div className="worker-performance-card">
                                        <span>Final</span>
                                        <strong>{performance.final}</strong>
                                    </div>

                                    <div className="worker-performance-card">
                                        <span>Pending</span>
                                        <strong>{performance.pending}</strong>
                                    </div>

                                    <div className="worker-performance-card">
                                        <span>Remaining</span>
                                        <strong>{performance.remaining}</strong>
                                    </div>

                                    <div className="worker-performance-card">
                                        <span>Conversion Rate</span>
                                        <strong>{performance.conversionRate}%</strong>
                                    </div>

                                </div>

                                <div className="worker-performance-chart">
                                    <h3>Lead Performance Overview</h3>

                                    <div className="worker-performance-bar">
                                        {performance.total > 0 && (
                                            <>
                                                <div
                                                    className="performance-final"
                                                    style={{
                                                        width: `${(performance.final / performance.total) * 100}%`
                                                    }}
                                                />

                                                <div
                                                    className="performance-pending"
                                                    style={{
                                                        width: `${(performance.pending / performance.total) * 100}%`
                                                    }}
                                                />

                                                <div
                                                    className="performance-remaining"
                                                    style={{
                                                        width: `${(performance.remaining / performance.total) * 100}%`
                                                    }}
                                                />
                                            </>
                                        )}
                                    </div>

                                    <div className="worker-performance-legend">
                                        <span>Final: {performance.final}</span>
                                        <span>Pending: {performance.pending}</span>
                                        <span>Remaining: {performance.remaining}</span>
                                    </div>
                                </div>
                            </>
                        )}
                    </>
                )}
            </section>

            {/* Assigned Leads Toggle */}
            <section className="worker-leads-section">

                <div className="worker-section-heading">
                    <div>
                        <span className="worker-eyebrow">CUSTOMER MANAGEMENT</span>
                        <h2>My Assigned Leads</h2>
                        <p>Manage calls, customer responses and final submissions.</p>
                    </div>

                    <button
                        className="worker-refresh"
                        onClick={fetchLeads}
                    >
                        Refresh Leads
                    </button>
                </div>

                <button
                    type="button"
                    className="worker-refresh"
                    onClick={() => setShowLeads((prev) => !prev)}
                    style={{
                        width: "100%",
                        marginBottom: showLeads ? "20px" : "0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center"
                    }}
                >
                    <span>
                        {showLeads ? "Hide" : "Show"} Assigned Leads ({totalLeads})
                    </span>
                    <span>{showLeads ? "▲" : "▼"}</span>
                </button>

                {showLeads && (
                    <>
                        <div className="worker-filters">
                            {FILTER_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    className={filter === option.value ? "active" : ""}
                                    onClick={() => setFilter(option.value)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>

                        {/* Search Leads */}
                        <div style={{
                            marginTop: "15px",
                            marginBottom: "15px"
                        }}>
                            <input
                                type="text"
                                placeholder="Search by customer name or phone number..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                style={{
                                    width: "100%",
                                    padding: "13px 15px",
                                    border: "1px solid #d1d5db",
                                    borderRadius: "8px",
                                    fontSize: "15px",
                                    boxSizing: "border-box"
                                }}
                            />
                        </div>

                        {filter === "In Progress" && (
                            <div className="worker-response-filter">
                                <label>Filter by Call Response</label>

                                <select
                                    value={responseFilter}
                                    onChange={(e) => setResponseFilter(e.target.value)}
                                >
                                    <option value="All">All Responses</option>

                                    {RESPONSE_OPTIONS.map((status) => (
                                        <option key={status} value={status}>
                                            {status}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {error && (
                            <div className="worker-error">{error}</div>
                        )}

                        {!error && leads.length === 0 && (
                            <div className="worker-empty">
                                <h3>No leads assigned yet</h3>
                                <p>New customer leads assigned by Admin will appear here.</p>
                            </div>
                        )}

                        {!error && leads.length > 0 && filteredLeads.length === 0 && (
                            <div className="worker-empty">
                                <h3>No matching leads found</h3>
                                <p>No leads match your search or selected filter.</p>
                            </div>
                        )}

                        <div className="worker-leads-grid">

                            {filteredLeads.map((lead) => {
                                const locked = isLocked(lead);
                                const edit = edits[lead._id] || {};

                                const latestResponse =
                                    (lead.responseStatuses || []).slice(-1)[0];

                                const address = {
                                    ...EMPTY_ADDRESS,
                                    ...(edit.address || {})
                                };

                                return (
                                    <article
                                        className="worker-lead-card"
                                        key={lead._id}
                                    >

                                        <div className="worker-card-top">
                                            <div>
                                                <span className="worker-card-label">CUSTOMER PHONE</span>
                                                <h3>{lead.phone}</h3>
                                            </div>

                                            <span className={`worker-status ${getStatusClass(lead.workflowStatus)}`}>
                                                {lead.workflowStatus || "Assigned"}
                                            </span>
                                        </div>

                                        <div className="worker-customer-message">
                                            <span>ORIGINAL CUSTOMER MESSAGE</span>
                                            <p>{lead.firstMessage || "No message available."}</p>
                                        </div>

                                        {lead.adminNotes && (
                                            <div className="worker-admin-notes">
                                                <strong>Admin Instructions</strong>
                                                <p>{lead.adminNotes}</p>
                                            </div>
                                        )}

                                        <div className="worker-contact-actions">
                                            <a href={`tel:${lead.phone}`} className="worker-call-btn">
                                                Call Customer
                                            </a>

                                            <a
                                                href={`https://wa.me/${String(lead.phone).replace(/\D/g, "")}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="worker-whatsapp-btn"
                                            >
                                                WhatsApp
                                            </a>
                                        </div>

                                        <div className="worker-lead-meta">
                                            <span>
                                                Received:{" "}
                                                {lead.receivedAt
                                                    ? new Date(lead.receivedAt).toLocaleString()
                                                    : "Not available"}
                                            </span>
                                        </div>

                                        {latestResponse && (
                                            <div className="worker-last-response">
                                                <strong>Latest Call Response</strong>
                                                <span>{latestResponse}</span>
                                            </div>
                                        )}

                                        {lead.review && (
                                            <div className="worker-admin-notes">
                                                <strong>Customer Requirement / Discussion</strong>
                                                <p>{lead.review}</p>
                                            </div>
                                        )}

                                        {lead.followUpAt && (
                                            <div className="worker-lead-meta">
                                                <strong>Follow-up Date: </strong>
                                                {new Date(lead.followUpAt).toLocaleString()}
                                            </div>
                                        )}

                                        {lead.responseStatuses?.length > 0 && (
                                            <div className="worker-lead-meta">
                                                <strong>Response History: </strong>
                                                {lead.responseStatuses.join(" → ")}
                                            </div>
                                        )}

                                        {locked ? (
                                            <div className="worker-locked-message">
                                                <strong>
                                                    {lead.workflowStatus === "Approved"
                                                        ? "Lead Approved"
                                                        : "Final Details Submitted"}
                                                </strong>

                                                <p>
                                                    {lead.workflowStatus === "Approved"
                                                        ? "Admin has approved this customer submission."
                                                        : "Your submission is with Admin for review. Editing is disabled."}
                                                </p>

                                                {lead.workerSubmission?.finalDetails && (
                                                    <p>
                                                        <strong>Submitted Details:</strong>{" "}
                                                        {lead.workerSubmission.finalDetails}
                                                    </p>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                {/* Call Response Form Toggle */}
                                                <button
                                                    type="button"
                                                    className="worker-refresh"
                                                    onClick={() =>
                                                        setOpenResponseForms((prev) => ({
                                                            ...prev,
                                                            [lead._id]: !prev[lead._id]
                                                        }))
                                                    }
                                                    style={{
                                                        width: "100%",
                                                        marginTop: "15px",
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center"
                                                    }}
                                                >
                                                    <span>
                                                        {openResponseForms[lead._id]
                                                            ? "Hide Call Response"
                                                            : "Show Call Response"}
                                                    </span>
                                                    <span>
                                                        {openResponseForms[lead._id] ? "▲" : "▼"}
                                                    </span>
                                                </button>

                                                {openResponseForms[lead._id] && (
                                                    <section className="worker-form-section">

                                                        <div className="worker-form-heading">
                                                            <span>01</span>
                                                            <div>
                                                                <h4>Call Response</h4>
                                                                <p>Record what happened after calling.</p>
                                                            </div>
                                                        </div>

                                                        <label>Customer Response</label>

                                                        <select
                                                            value={edit.responseStatus || ""}
                                                            onChange={(e) =>
                                                                updateEdit(lead._id, "responseStatus", e.target.value)
                                                            }
                                                        >
                                                            <option value="">Select call response</option>

                                                            {RESPONSE_OPTIONS.map((status) => (
                                                                <option key={status} value={status}>
                                                                    {status}
                                                                </option>
                                                            ))}
                                                        </select>

                                                        {INTEREST_RESPONSES.includes(edit.responseStatus) && (
                                                            <>
                                                                <label>Follow-up Date (if required)</label>

                                                                <input
                                                                    type="datetime-local"
                                                                    value={getEdit(lead, "followUpAt", "")}
                                                                    onChange={(e) =>
                                                                        updateEdit(lead._id, "followUpAt", e.target.value)
                                                                    }
                                                                />

                                                                <label>Customer Requirement</label>

                                                                <textarea
                                                                    placeholder="What does the customer need?"
                                                                    value={getEdit(lead, "requirement", "")}
                                                                    onChange={(e) =>
                                                                        updateEdit(lead._id, "requirement", e.target.value)
                                                                    }
                                                                />

                                                                <label>Discussion / Review</label>

                                                                <textarea
                                                                    placeholder="Enter call discussion and customer feedback..."
                                                                    value={getEdit(lead, "review", "")}
                                                                    onChange={(e) =>
                                                                        updateEdit(lead._id, "review", e.target.value)
                                                                    }
                                                                />
                                                            </>
                                                        )}

                                                        <button
                                                            className="worker-save-btn"
                                                            onClick={() => handleSaveResponse(lead)}
                                                            disabled={savingId === lead._id}
                                                        >
                                                            {savingId === lead._id ? "Saving..." : "Save Call Update"}
                                                        </button>

                                                    </section>
                                                )}

                                                {/* Final Submission Form Toggle */}
                                                <button
                                                    type="button"
                                                    className="worker-refresh"
                                                    onClick={() =>
                                                        setOpenSubmissionForms((prev) => ({
                                                            ...prev,
                                                            [lead._id]: !prev[lead._id]
                                                        }))
                                                    }
                                                    style={{
                                                        width: "100%",
                                                        marginTop: "15px",
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center"
                                                    }}
                                                >
                                                    <span>
                                                        {openSubmissionForms[lead._id]
                                                            ? "Hide Final Customer Submission"
                                                            : "Show Final Customer Submission"}
                                                    </span>
                                                    <span>
                                                        {openSubmissionForms[lead._id] ? "▲" : "▼"}
                                                    </span>
                                                </button>

                                                {openSubmissionForms[lead._id] && (
                                                    <section className="worker-form-section worker-final-section">

                                                        <div className="worker-form-heading">
                                                            <span>02</span>
                                                            <div>
                                                                <h4>Final Customer Submission</h4>
                                                                <p>Fill this when customer details are finalized.</p>
                                                            </div>
                                                        </div>

                                                        <label>Customer Name</label>

                                                        <input
                                                            type="text"
                                                            placeholder="Enter customer name"
                                                            value={getEdit(lead, "customerName", lead.customerName || "")}
                                                            onChange={(e) =>
                                                                updateEdit(lead._id, "customerName", e.target.value)
                                                            }
                                                        />

                                                        <div className="worker-address-grid">

                                                            {[
                                                                ["village", "Village"],
                                                                ["postOffice", "Post Office"],
                                                                ["district", "District"],
                                                                ["state", "State"],
                                                                ["pinCode", "PIN Code"],
                                                                ["landmark", "Landmark"]
                                                            ].map(([field, label]) => (
                                                                <div key={field}>
                                                                    <label>{label}</label>
                                                                    <input
                                                                        inputMode={field === "pinCode" ? "numeric" : undefined}
                                                                        maxLength={field === "pinCode" ? 6 : undefined}
                                                                        value={address[field]}
                                                                        placeholder={label}
                                                                        onChange={(e) =>
                                                                            updateEdit(
                                                                                lead._id,
                                                                                "address",
                                                                                {
                                                                                    ...address,
                                                                                    [field]: field === "pinCode"
                                                                                        ? e.target.value.replace(/\D/g, "").slice(0, 6)
                                                                                        : e.target.value
                                                                                }
                                                                            )
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}

                                                        </div>

                                                        <label>Final Details</label>

                                                        <textarea
                                                            placeholder="Enter finalized customer details..."
                                                            value={getEdit(lead, "finalDetails", "")}
                                                            onChange={(e) =>
                                                                updateEdit(lead._id, "finalDetails", e.target.value)
                                                            }
                                                        />

                                                        <label>Final Price</label>

                                                        <input
                                                            type="number"
                                                            min="0"
                                                            placeholder="Enter price"
                                                            value={getEdit(lead, "price", "")}
                                                            onChange={(e) =>
                                                                updateEdit(lead._id, "price", e.target.value)
                                                            }
                                                        />

                                                        <button
                                                            className="worker-submit-btn"
                                                            onClick={() => handleFinalSubmit(lead)}
                                                            disabled={submittingId === lead._id}
                                                        >
                                                            {submittingId === lead._id
                                                                ? "Submitting..."
                                                                : "Submit to Admin for Approval"}
                                                        </button>

                                                    </section>
                                                )}
                                            </>
                                        )}

                                    </article>
                                );
                            })}

                        </div>
                    </>
                )}
            </section>
        </div>
    );
}

export default WorkerDashboard;
