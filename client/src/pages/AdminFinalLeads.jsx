import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";
import "./AdminFinalLeads.css";

function AdminFinalLeads() {
    const navigate = useNavigate();

    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Custom Date & Worker Filters
    const [showCalendar, setShowCalendar] = useState(false);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedWorker, setSelectedWorker] = useState("all");

    useEffect(() => {
        const fetchFinalLeads = async () => {
            try {
                const response = await API.get("/admin/leads");

                const approvedLeads = (response.data.leads || []).filter(
                    (lead) => lead.workflowStatus === "Approved"
                );

                setLeads(approvedLeads);
            } catch (err) {
                setError(
                    err.response?.data?.message ||
                    "Unable to load final leads."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchFinalLeads();
    }, []);

    const handleDeleteLead = async (lead) => {
        if (!window.confirm(`Delete approved lead ${lead.phone} from CRM? (Google Sheet data safe rahega)`)) {
            return;
        }

        try {
            await API.delete(`/admin/leads/${lead._id}`);
            setLeads((prev) => prev.filter((item) => item._id !== lead._id));
        } catch (err) {
            alert(err.response?.data?.message || "Unable to delete lead.");
        }
    };

    const formatDate = (date) => {
        if (!date) return "-";

        const parsed = new Date(date);

        return Number.isNaN(parsed.getTime())
            ? "-"
            : parsed.toLocaleString();
    };

    const getAddress = (address = {}) => {
        return [
            address.village,
            address.postOffice,
            address.district,
            address.state,
            address.pinCode,
            address.landmark
        ].filter(Boolean).join(", ") || "-";
    };

    // Unique Workers List from Leads
    const workerNames = Array.from(
        new Set(
            leads
                .map((lead) => lead.assignedTo?.name)
                .filter(Boolean)
        )
    );

    // Date & Worker Filtering
    const filteredLeads = leads.filter((lead) => {
        if (selectedWorker !== "all") {
            const wName = lead.assignedTo?.name || "Unassigned";
            if (wName !== selectedWorker) return false;
        }

        const targetDate = lead.approvedAt || lead.receivedAt;
        if (!targetDate) return true;
        const d = new Date(targetDate);

        if (startDate) {
            const start = new Date(`${startDate}T00:00:00.000+05:30`);
            if (d < start) return false;
        }
        if (endDate) {
            const end = new Date(`${endDate}T23:59:59.999+05:30`);
            if (d > end) return false;
        }
        return true;
    });

    const isFiltered = selectedWorker !== "all" || startDate !== "" || endDate !== "";

    return (
        <div className="final-leads-page">
            <div className="final-leads-container">

                <header className="final-leads-header">
                    <div>
                        <p>ADMIN MANAGEMENT</p>
                        <h1>Final Leads</h1>
                        <span>All admin-approved customer leads.</span>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                        {/* Worker Filter Dropdown */}
                        <select
                            value={selectedWorker}
                            onChange={(e) => setSelectedWorker(e.target.value)}
                            style={{
                                padding: "10px 14px",
                                borderRadius: "8px",
                                border: "1px solid #cbd5e1",
                                backgroundColor: "#ffffff",
                                color: "#1e293b",
                                fontWeight: "600",
                                fontSize: "14px",
                                cursor: "pointer"
                            }}
                        >
                            <option value="all">All Workers</option>
                            {workerNames.map((name) => (
                                <option key={name} value={name}>
                                    {name}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            onClick={() => setShowCalendar((prev) => !prev)}
                            style={{ backgroundColor: "#ffffff", color: "#1e293b", border: "1px solid #cbd5e1" }}
                        >
                            📅 {showCalendar ? "Hide Calendar" : "Customize Date"}
                        </button>

                        <button onClick={() => navigate("/admin/dashboard")}>
                            ← Back to Dashboard
                        </button>
                    </div>
                </header>

                {showCalendar && (
                    <div style={{
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                        backgroundColor: "#ffffff",
                        padding: "12px 16px",
                        borderRadius: "10px",
                        marginBottom: "16px",
                        border: "1px solid #e2e8f0",
                        flexWrap: "wrap"
                    }}>
                        <label style={{ fontWeight: "600", fontSize: "14px" }}>
                            From:{" "}
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                            />
                        </label>
                        <label style={{ fontWeight: "600", fontSize: "14px" }}>
                            To:{" "}
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                            />
                        </label>
                        {isFiltered && (
                            <button
                                type="button"
                                onClick={() => {
                                    setStartDate("");
                                    setEndDate("");
                                    setSelectedWorker("all");
                                }}
                                style={{
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    border: "none",
                                    backgroundColor: "#ef4444",
                                    color: "#fff",
                                    cursor: "pointer",
                                    fontWeight: "600"
                                }}
                            >
                                Reset
                            </button>
                        )}
                    </div>
                )}

                {/* Side-by-side Count Boxes */}
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "20px" }}>
                    <div className="final-leads-count" style={{ marginBottom: 0 }}>
                        <span>Total Approved Leads</span>
                        <h2>{leads.length}</h2>
                    </div>

                    <div className="final-leads-count" style={{ marginBottom: 0 }}>
                        <span>
                            {selectedWorker !== "all"
                                ? `${selectedWorker} Leads`
                                : "Filtered Leads"}
                        </span>
                        <h2 style={{ color: "#2563eb" }}>{filteredLeads.length}</h2>
                    </div>
                </div>

                {loading ? (
                    <p className="final-leads-message">Loading final leads...</p>
                ) : error ? (
                    <p className="final-leads-error">{error}</p>
                ) : filteredLeads.length === 0 ? (
                    <div className="final-leads-empty">
                        <h3>No Final Leads Found</h3>
                        <p>Admin-approved leads for selected filters will appear here.</p>
                    </div>
                ) : (
                    <div className="final-leads-list">
                        {filteredLeads.map((lead) => {
                            const submission = lead.workerSubmission || {};

                            return (
                                <article className="final-lead-card" key={lead._id}>
                                    <div className="final-lead-top">
                                        <div>
                                            <h3>{lead.customerName || "Customer"}</h3>
                                            <a href={`tel:${lead.phone}`}>
                                                {lead.phone || "-"}
                                            </a>
                                        </div>

                                        <div className="final-lead-actions">
                                            <span>APPROVED</span>
                                            <button
                                                type="button"
                                                className="final-lead-delete-btn"
                                                onClick={() => handleDeleteLead(lead)}
                                                title="Delete Lead"
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>

                                    <div className="final-lead-details">
                                        <p>
                                            <strong>Address:</strong>{" "}
                                            {getAddress(submission.address)}
                                        </p>

                                        <p>
                                            <strong>Final Details:</strong>{" "}
                                            {submission.finalDetails || "-"}
                                        </p>

                                        <p>
                                            <strong>Price:</strong>{" "}
                                            {submission.price ?? "-"}
                                        </p>

                                        <p>
                                            <strong>Worker:</strong>{" "}
                                            {lead.assignedTo?.name || "-"}
                                        </p>

                                        <p>
                                            <strong>Approval Date:</strong>{" "}
                                            {formatDate(lead.approvedAt)}
                                        </p>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

            </div>
        </div>
    );
}

export default AdminFinalLeads;
