
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";
import "./AdminLeads.css";

function AdminLeads() {
    const navigate = useNavigate();

    const [leads, setLeads] = useState([]);
    const [workers, setWorkers] = useState([]);
    const [selectedLeadIds, setSelectedLeadIds] = useState([]);
    const [bulkWorkerId, setBulkWorkerId] = useState("");
    const [adminNotes, setAdminNotes] = useState({});
    const [search, setSearch] = useState("");
    const [activeFilter, setActiveFilter] = useState("All");

    // Worker filters
    const [selectedWorkerId, setSelectedWorkerId] = useState("All");
    const [pendingWorkerId, setPendingWorkerId] = useState("All");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [workerError, setWorkerError] = useState("");
    const [bulkAssigning, setBulkAssigning] = useState(false);

     const [editingLeadId, setEditingLeadId] = useState(null);
     const [editForm, setEditForm] = useState({});
    const [approvingLeadId, setApprovingLeadId] = useState(null);

    useEffect(() => {
        const loadData = async () => {
            try {
                const response = await API.get("/admin/leads");
                setLeads(response.data.leads || []);
            } catch (err) {
                setError(
                    err.response?.data?.message ||
                    "Unable to load leads"
                );
            } finally {
                setLoading(false);
            }

            try {
                const response = await API.get("/admin/dashboard");
                setWorkers(
                    response.data.dashboard?.workerStats || []
                );
            } catch (err) {
                console.error(err);
                setWorkerError("Worker list could not be loaded.");
            }
        };

        loadData();
    }, []);

    const isUnassigned = (lead) =>
        lead.workflowStatus === "Unassigned" && !lead.assignedTo;

    const counts = useMemo(() => ({
        all: leads.length,
        unassigned: leads.filter(isUnassigned).length,
        assigned: leads.filter(
            (lead) => lead.workflowStatus === "Assigned"
        ).length,
        inProgress: leads.filter(
            (lead) => lead.workflowStatus === "In Progress"
        ).length,
        submitted: leads.filter(
            (lead) => lead.workflowStatus === "Final Submitted"
        ).length,
        approved: leads.filter(
            (lead) => lead.workflowStatus === "Approved"
        ).length
    }), [leads]);

    const filteredLeads = useMemo(() => {
        const term = search.trim().toLowerCase();

        return leads.filter((lead) => {
            const matchesSearch =
                !term ||
                (lead.phone || "").toLowerCase().includes(term) ||
                (lead.firstMessage || "").toLowerCase().includes(term) ||
                (lead.assignedTo?.name || "").toLowerCase().includes(term);

            let matchesFilter = true;

            if (activeFilter === "Unassigned") {
                matchesFilter = isUnassigned(lead);

            } else if (activeFilter === "Assigned") {
                const assignedWorkerId =
                    lead.assignedTo?._id || lead.assignedTo;

                matchesFilter =
                    lead.workflowStatus === "Assigned" &&
                    (
                        selectedWorkerId === "All" ||
                        String(assignedWorkerId) === String(selectedWorkerId)
                    );

            } else if (activeFilter === "Final Submitted") {
                const assignedWorkerId =
                    lead.assignedTo?._id || lead.assignedTo;

                matchesFilter =
                    lead.workflowStatus === "Final Submitted" &&
                    (
                        pendingWorkerId === "All" ||
                        String(assignedWorkerId) === String(pendingWorkerId)
                    );

            } else if (activeFilter !== "All") {
                matchesFilter = lead.workflowStatus === activeFilter;
            }

            return matchesSearch && matchesFilter;
        });
    }, [
        leads,
        search,
        activeFilter,
        selectedWorkerId,
        pendingWorkerId
    ]);

    const selectableLeads = filteredLeads.filter(isUnassigned);

    const allVisibleSelected =
        selectableLeads.length > 0 &&
        selectableLeads.every((lead) =>
            selectedLeadIds.includes(lead._id)
        );

    const toggleLead = (leadId, checked) => {
        setSelectedLeadIds((previous) =>
            checked
                ? [...new Set([...previous, leadId])]
                : previous.filter((id) => id !== leadId)
        );
    };

    const toggleSelectAll = (checked) => {
        const visibleIds = selectableLeads.map((lead) => lead._id);

        setSelectedLeadIds((previous) =>
            checked
                ? [...new Set([...previous, ...visibleIds])]
                : previous.filter((id) => !visibleIds.includes(id))
        );
    };

    const handleBulkAssign = async () => {
        if (!bulkWorkerId) {
            alert("Please select a worker.");
            return;
        }

        const selectedLeads = leads.filter(
            (lead) =>
                selectedLeadIds.includes(lead._id) &&
                isUnassigned(lead)
        );

        if (selectedLeads.length === 0) {
            alert("Please select at least one unassigned lead.");
            return;
        }

        if (!window.confirm(
            `Assign ${selectedLeads.length} leads to this worker?`
        )) return;

        setBulkAssigning(true);

        const successfulIds = [];
        const failedIds = [];
        const updatedLeads = {};

        try {
            for (const lead of selectedLeads) {
                try {
                    const response = await API.put(
                        `/admin/leads/${lead._id}/assign`,
                        {
                            workerId: bulkWorkerId,
                            adminNotes: adminNotes[lead._id] || ""
                        }
                    );

                    successfulIds.push(lead._id);
                    updatedLeads[lead._id] = response.data.lead;
                } catch (err) {
                    failedIds.push(lead._id);
                }
            }

            setLeads((previous) =>
                previous.map((lead) =>
                    updatedLeads[lead._id] || lead
                )
            );

            setSelectedLeadIds(failedIds);
            setBulkWorkerId("");

            alert(
                `${successfulIds.length} leads assigned successfully.` +
                (failedIds.length
                    ? ` ${failedIds.length} leads could not be assigned.`
                    : "")
            );
        } finally {
            setBulkAssigning(false);
        }
    };

const handleAdminFinalSubmit = async (lead) => {
    const address = editForm.address || lead.workerSubmission?.address || {};

    const payload = {
        customerName: editForm.customerName ?? lead.customerName ?? "",
        phone: editForm.phone ?? lead.phone ?? "",
        address,
        finalDetails: editForm.finalDetails ?? lead.workerSubmission?.finalDetails ?? "",
        price: editForm.price ?? lead.workerSubmission?.price ?? ""
    };

    if (!payload.customerName.trim() || !payload.phone.trim()) {
        alert("Customer name and phone are required.");
        return;
    }

    if (
        payload.price === "" ||
        payload.price === null ||
        !Number.isFinite(Number(payload.price)) ||
        Number(payload.price) < 0
    ) {
        alert("Please enter a valid price.");
        return;
    }

    if (!window.confirm("Are you sure you want to approve this lead?")) {
        return;
    }

    setApprovingLeadId(lead._id);

    try {
        const response = await API.put(
            `/admin/leads/${lead._id}/approve`,
            payload
        );

        setLeads((previous) =>
            previous.map((item) =>
                item._id === lead._id ? response.data.lead : item
            )
        );

        setEditingLeadId(null);
        setEditForm({});

        alert(response.data.message);
    } catch (err) {
        alert(
            err.response?.data?.message ||
            "Unable to approve this lead."
        );
    } finally {
        setApprovingLeadId(null);
    }
};

    const handleDeleteLead = async (lead) => {
        if (!window.confirm(`Delete lead ${lead.phone} from CRM? (Google Sheet data safe rahega)`)) {
            return;
        }

        try {
            await API.delete(`/admin/leads/${lead._id}`);
            setLeads((prev) => prev.filter((item) => item._id !== lead._id));
            setSelectedLeadIds((prev) => prev.filter((id) => id !== lead._id));
        } catch (err) {
            alert(err.response?.data?.message || "Unable to delete lead.");
        }
    };


    const getStatusClass = (status) => {
        switch (status) {
            case "Unassigned": return "status-unassigned";
            case "Assigned": return "status-assigned";
            case "In Progress": return "status-progress";
            case "Final Submitted": return "status-submitted";
            case "Approved": return "status-approved";
            default: return "status-default";
        }
    };

    const formatDate = (date) => {
        if (!date) return "-";

        const parsed = new Date(date);

        return Number.isNaN(parsed.getTime())
            ? "-"
            : parsed.toLocaleString();
    };

    if (loading) {
        return <div className="leads-page">Loading leads...</div>;
    }

    if (error) {
        return (
            <div className="leads-page">
                <p>{error}</p>
                <button onClick={() => navigate("/admin/dashboard")}>
                    Back to Dashboard
                </button>
            </div>
        );
    }

    return (
        <div className="leads-page">
            <div className="leads-container">

                <header className="leads-header">
                    <div>
                        <p className="leads-eyebrow">ADMIN MANAGEMENT</p>
                        <h1>All Leads</h1>
                        <p className="leads-subtitle">
                            Manage customer enquiries and worker assignments.
                        </p>
                    </div>

                    <button
                        className="leads-back-button"
                        onClick={() => navigate("/admin/dashboard")}
                    >
                        ← Back to Dashboard
                    </button>
                </header>

                <section className="leads-stats">
                    <div className="leads-stat-card">
                        <span className="stat-icon">▤</span>
                        <div><p>Total Leads</p><h2>{counts.all}</h2></div>
                    </div>
                    <div className="leads-stat-card">
                        <span className="stat-icon stat-orange">◷</span>
                        <div><p>Unassigned</p><h2>{counts.unassigned}</h2></div>
                    </div>
                    <div className="leads-stat-card">
                        <span className="stat-icon stat-blue">↗</span>
                        <div><p>Assigned</p><h2>{counts.assigned}</h2></div>
                    </div>
                    <div className="leads-stat-card">
                        <span className="stat-icon stat-green">✓</span>
                        <div><p>Approved</p><h2>{counts.approved}</h2></div>
                    </div>
                </section>

                <section className="leads-content">
                    <div className="leads-toolbar">
                        <div>
                            <h2>Customer Enquiries</h2>
                            <p>Search, select and assign customer leads.</p>
                        </div>

                        <div className="leads-search">
                            <span>⌕</span>
                            <input
                                placeholder="Search phone, message or worker..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="leads-filters">
                        {[
                            ["All", counts.all],
                            ["Unassigned", counts.unassigned],
                            ["Assigned", counts.assigned],
                            ["In Progress", counts.inProgress],
                            ["Final Submitted", counts.submitted],
                            ["Approved", counts.approved]
                        ].map(([label, count]) => (
                            <button
                                key={label}
                                className={
                                    activeFilter === label
                                        ? "lead-filter active"
                                        : "lead-filter"
                                }
                                onClick={() => {
                                    setActiveFilter(label);

                                    if (label === "Assigned") {
                                        setSelectedWorkerId("All");
                                    }

                                    if (label === "Final Submitted") {
                                        setPendingWorkerId("All");
                                    }
                                }}
                            >
                                {label} <span>{count}</span>
                            </button>
                        ))}
                    </div>

                    {activeFilter === "Assigned" && (
                        <div className="assigned-worker-filter-container">
                            <label htmlFor="assignedWorkerFilter">
                                Filter by Worker:
                            </label>

                            <select
                                id="assignedWorkerFilter"
                                className="assigned-worker-filter"
                                value={selectedWorkerId}
                                onChange={(e) =>
                                    setSelectedWorkerId(e.target.value)
                                }
                            >
                                <option value="All">All Workers</option>

                                {workers.map((worker) => (
                                    <option
                                        key={worker.workerId}
                                        value={worker.workerId}
                                    >
                                        {worker.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {activeFilter === "Final Submitted" && (
                        <div className="assigned-worker-filter-container">
                            <label htmlFor="pendingWorkerFilter">
                                Filter Pending by Worker:
                            </label>

                            <select
                                id="pendingWorkerFilter"
                                className="assigned-worker-filter"
                                value={pendingWorkerId}
                                onChange={(e) =>
                                    setPendingWorkerId(e.target.value)
                                }
                            >
                                <option value="All">All Workers</option>

                                {workers.map((worker) => (
                                    <option
                                        key={worker.workerId}
                                        value={worker.workerId}
                                    >
                                        {worker.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {workerError && (
                        <p className="leads-warning">{workerError}</p>
                    )}

                    <div className="bulk-selection-bar">
                        <label>
                            <input
                                type="checkbox"
                                checked={allVisibleSelected}
                                onChange={(e) =>
                                    toggleSelectAll(e.target.checked)
                                }
                            />
                            Select All Unassigned
                        </label>

                        <span>
                            {selectedLeadIds.length} leads selected
                        </span>
                    </div>

                    {selectedLeadIds.length > 0 && (
                        <div className="bulk-assignment-panel">
                            <div>
                                <h3>Assign Selected Leads</h3>
                                <p>
                                    {selectedLeadIds.length} customer enquiries
                                    selected
                                </p>
                            </div>

                            <select
                                value={bulkWorkerId}
                                onChange={(e) =>
                                    setBulkWorkerId(e.target.value)
                                }
                            >
                                <option value="">Choose Worker</option>
                                {workers.map((worker) => (
                                    <option
                                        key={worker.workerId}
                                        value={worker.workerId}
                                    >
                                        {worker.name}
                                    </option>
                                ))}
                            </select>

                            <button
                                onClick={handleBulkAssign}
                                disabled={bulkAssigning || !workers.length}
                            >
                                {bulkAssigning
                                    ? "Assigning..."
                                    : `Submit & Assign ${selectedLeadIds.length} Leads`}
                            </button>
                        </div>
                    )}

                    {filteredLeads.length === 0 ? (
                        <div className="leads-empty">
                            <h3>No leads found</h3>
                            <p>No leads match your search or filter.</p>
                        </div>
                    ) : (
                        <div className="lead-cards">
                            {filteredLeads.map((lead) => (
                                <article className="lead-card" key={lead._id}>
                                                                        <div className="lead-card-top">
                                        <div className="lead-customer">
                                            {isUnassigned(lead) && (
                                                <input
                                                    type="checkbox"
                                                    className="lead-select-checkbox"
                                                    checked={selectedLeadIds.includes(lead._id)}
                                                    onChange={(e) =>
                                                        toggleLead(
                                                            lead._id,
                                                            e.target.checked
                                                        )
                                                    }
                                                />
                                            )}

                                            <div className="lead-avatar">
                                                {(lead.phone || "?").slice(-2)}
                                            </div>

                                            <div>
                                                <h3>{lead.customerName || "New Customer"}</h3>
                                                <a href={`tel:${lead.phone}`}>
                                                    {lead.phone}
                                                </a>
                                            </div>
                                        </div>

                                        <div className="lead-card-actions">
                                            <span className={`lead-status ${getStatusClass(lead.workflowStatus)}`}>
                                                {lead.workflowStatus}
                                            </span>

                                            <button
                                                type="button"
                                                className="lead-delete-btn"
                                                onClick={() => handleDeleteLead(lead)}
                                                title="Delete Lead"
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>


                                    <div className="lead-message-section">
                                        <p className="field-label">
                                            ORIGINAL CUSTOMER MESSAGE
                                        </p>
                                        <div className="lead-message">
                                            {lead.firstMessage || "No message available"}
                                        </div>
                                    </div>

                                    <div className="lead-meta">
                                        <span>
                                            <strong>Received:</strong> {formatDate(lead.receivedAt)}
                                        </span>
                                        <span>
                                            <strong>Worker:</strong>{" "}
                                            {lead.assignedTo?.name || "Not assigned"}
                                        </span>
                                    </div>

                                    {isUnassigned(lead) && (
                                        <div className="lead-assignment">
                                            <label>
                                                Additional Instructions
                                                <span className="optional-label"> (Optional)</span>
                                            </label>

                                            <textarea
                                                rows="2"
                                                placeholder="Optional details for the worker..."
                                                value={adminNotes[lead._id] || ""}
                                                onChange={(e) =>
                                                    setAdminNotes((previous) => ({
                                                        ...previous,
                                                        [lead._id]: e.target.value
                                                    }))
                                                }
                                            />
                                        </div>
                                    )}

                                    {!isUnassigned(lead) && lead.adminNotes && (
                                        <div className="saved-admin-notes">
                                            <p className="field-label">ADMIN INSTRUCTIONS</p>
                                            <p>{lead.adminNotes}</p>
                                        </div>
                                    )}

                                 
{lead.workflowStatus === "Final Submitted" && (
    <div className="admin-review-section">

        <h3>Worker Submitted Details</h3>

        {editingLeadId === lead._id ? (
            <div className="admin-edit-form">

                <label>Customer Name</label>
                <input
                    value={editForm.customerName ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            customerName: e.target.value
                        }))
                    }
                />

                <label>Phone Number</label>
                <input
                    value={editForm.phone ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            phone: e.target.value
                        }))
                    }
                />

                <label>Village</label>
                <input
                    value={editForm.address?.village ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                village: e.target.value
                            }
                        }))
                    }
                />

                <label>Post Office</label>
                <input
                    value={editForm.address?.postOffice ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                postOffice: e.target.value
                            }
                        }))
                    }
                />

                <label>District</label>
                <input
                    value={editForm.address?.district ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                district: e.target.value
                            }
                        }))
                    }
                />

                <label>State</label>
                <input
                    value={editForm.address?.state ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                state: e.target.value
                            }
                        }))
                    }
                />

                <label>Pin Code</label>
                <input
                    value={editForm.address?.pinCode ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                pinCode: e.target.value
                            }
                        }))
                    }
                />

                <label>Landmark</label>
                <input
                    value={editForm.address?.landmark ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            address: {
                                ...prev.address,
                                landmark: e.target.value
                            }
                        }))
                    }
                />

                <label>Final Details</label>
                <textarea
                    rows="3"
                    value={editForm.finalDetails ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            finalDetails: e.target.value
                        }))
                    }
                />

                <label>Price</label>
                <input
                    type="number"
                    min="0"
                    value={editForm.price ?? ""}
                    onChange={(e) =>
                        setEditForm((prev) => ({
                            ...prev,
                            price: e.target.value
                        }))
                    }
                />

                <button
                    type="button"
                    onClick={() => {
                        setEditingLeadId(null);
                        setEditForm({});
                    }}
                >
                    Cancel Edit
                </button>

            </div>
        ) : (
            <div className="admin-submitted-details">

                <p>
                    <strong>Customer:</strong>{" "}
                    {lead.customerName || "-"}
                </p>

                <p>
                    <strong>Phone:</strong> {lead.phone || "-"}
                </p>

                <p>
                    <strong>Village:</strong>{" "}
                    {lead.workerSubmission?.address?.village || "-"}
                </p>

                <p>
                    <strong>Post Office:</strong>{" "}
                    {lead.workerSubmission?.address?.postOffice || "-"}
                </p>

                <p>
                    <strong>District:</strong>{" "}
                    {lead.workerSubmission?.address?.district || "-"}
                </p>

                <p>
                    <strong>State:</strong>{" "}
                    {lead.workerSubmission?.address?.state || "-"}
                </p>

                <p>
                    <strong>Pin Code:</strong>{" "}
                    {lead.workerSubmission?.address?.pinCode || "-"}
                </p>

                <p>
                    <strong>Landmark:</strong>{" "}
                    {lead.workerSubmission?.address?.landmark || "-"}
                </p>

                <p>
                    <strong>Final Details:</strong>{" "}
                    {lead.workerSubmission?.finalDetails || "-"}
                </p>

                <p>
                    <strong>Price:</strong>{" "}
                    {lead.workerSubmission?.price ?? "-"}
                </p>

                <button
                    type="button"
                    onClick={() => {
                        setEditingLeadId(lead._id);
                        setEditForm({
                            customerName: lead.customerName || "",
                            phone: lead.phone || "",
                            address: {
                                ...(lead.workerSubmission?.address || {})
                            },
                            finalDetails:
                                lead.workerSubmission?.finalDetails || "",
                            price:
                                lead.workerSubmission?.price ?? ""
                        });
                    }}
                >
                    Edit Details
                </button>

            </div>
        )}

        <button
            type="button"
            className="admin-final-submit-button"
            disabled={approvingLeadId === lead._id}
            onClick={() => handleAdminFinalSubmit(lead)}
        >
            {approvingLeadId === lead._id
                ? "Submitting..."
                : "Final Submit"}
        </button>

    </div>
)}



                                </article>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

export default AdminLeads;
