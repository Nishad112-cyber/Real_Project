import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";
import "./AdminFinalLeads.css";

function AdminCardDetails({ type }) {
    const navigate = useNavigate();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Custom Date Calendar & Worker Filter
    const [showCalendar, setShowCalendar] = useState(false);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedWorker, setSelectedWorker] = useState("all");

    const pageConfig = {
        total: {
            title: "Total Leads",
            subtitle: "All customer leads received in CRM.",
            countLabel: "Total Leads Count"
        },
        pending: {
            title: "Pending Leads",
            subtitle: "Leads submitted by workers and waiting for approval.",
            countLabel: "Total Pending Leads"
        },
        workers: {
            title: "Total Workers",
            subtitle: "All registered worker accounts.",
            countLabel: "Total Workers Count"
        }
    };

    const config = pageConfig[type] || pageConfig.total;

    useEffect(() => {
        setSelectedWorker("all");
        setStartDate("");
        setEndDate("");

        const fetchData = async () => {
            setLoading(true);
            setError("");
            try {
                if (type === "workers") {
                    const res = await API.get("/admin/dashboard");
                    setItems(res.data.dashboard?.workerStats || []);
                } else {
                    const res = await API.get("/admin/leads");
                    const allLeads = res.data.leads || [];
                    if (type === "pending") {
                        setItems(allLeads.filter((l) => l.workflowStatus === "Final Submitted"));
                    } else {
                        setItems(allLeads);
                    }
                }
            } catch (err) {
                setError(err.response?.data?.message || "Unable to load data.");
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [type]);

    const formatDate = (date) => {
        if (!date) return "-";
        const parsed = new Date(date);
        return Number.isNaN(parsed.getTime()) ? "-" : parsed.toLocaleString();
    };

    // Unique Workers for Pending Leads
    const workerNames = type === "pending"
        ? Array.from(new Set(items.map((item) => item.assignedTo?.name).filter(Boolean)))
        : [];

    // Date & Worker Filter Logic
    const filteredItems = items.filter((item) => {
        if (type === "pending" && selectedWorker !== "all") {
            const wName = item.assignedTo?.name || "Unassigned";
            if (wName !== selectedWorker) return false;
        }

        const rawDate = type === "workers"
            ? item.createdAt
            : (type === "pending" ? (item.submittedAt || item.receivedAt) : item.receivedAt);

        if (!rawDate) return true;
        const d = new Date(rawDate);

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
                        <h1>{config.title}</h1>
                        <span>{config.subtitle}</span>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                        {type === "pending" && (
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
                        )}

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
                        <span>{config.countLabel}</span>
                        <h2>{type === "pending" ? items.length : filteredItems.length}</h2>
                    </div>

                    {type === "pending" && (
                        <div className="final-leads-count" style={{ marginBottom: 0 }}>
                            <span>
                                {selectedWorker !== "all"
                                    ? `${selectedWorker} Pending`
                                    : "Filtered Pending"}
                            </span>
                            <h2 style={{ color: "#2563eb" }}>{filteredItems.length}</h2>
                        </div>
                    )}
                </div>

                {loading ? (
                    <p className="final-leads-message">Loading...</p>
                ) : error ? (
                    <p className="final-leads-error">{error}</p>
                ) : filteredItems.length === 0 ? (
                    <div className="final-leads-empty">
                        <h3>No Records Found</h3>
                        <p>No data available for the selected filter.</p>
                    </div>
                ) : (
                    <div className="final-leads-list">
                        {type === "workers" ? (
                            filteredItems.map((worker) => (
                                <article className="final-lead-card" key={worker.workerId}>
                                    <div className="final-lead-top">
                                        <div>
                                            <h3>{worker.name}</h3>
                                            <p>{worker.email}</p>
                                        </div>
                                        <span>{worker.isBlocked ? "BLOCKED" : "ACTIVE"}</span>
                                    </div>
                                    <div className="final-lead-details">
                                        <p><strong>Total Assigned:</strong> {worker.totalLeads}</p>
                                        <p><strong>Final Approved:</strong> {worker.finalLeads}</p>
                                        <p><strong>Pending:</strong> {worker.pendingLeads}</p>
                                        <p><strong>Remaining:</strong> {worker.remainingLeads}</p>
                                        <p><strong>Joined Date:</strong> {formatDate(worker.createdAt)}</p>
                                    </div>
                                </article>
                            ))
                        ) : (
                            filteredItems.map((lead) => (
                                <article className="final-lead-card" key={lead._id}>
                                    <div className="final-lead-top">
                                        <div>
                                            <h3>{lead.customerName || "Customer"}</h3>
                                            <a href={`tel:${lead.phone}`}>{lead.phone || "-"}</a>
                                        </div>
                                        <span>{lead.workflowStatus || "New"}</span>
                                    </div>
                                    <div className="final-lead-details">
                                        <p><strong>Message:</strong> {lead.message || "-"}</p>
                                        <p><strong>Assigned Worker:</strong> {lead.assignedTo?.name || "Unassigned"}</p>
                                        <p><strong>{type === "pending" ? "Submitted Date:" : "Received Date:"}</strong> {formatDate(type === "pending" ? (lead.submittedAt || lead.receivedAt) : lead.receivedAt)}</p>
                                    </div>
                                </article>
                            ))
                        )}
                    </div>
                )}

            </div>
        </div>
    );
}

export default AdminCardDetails;
