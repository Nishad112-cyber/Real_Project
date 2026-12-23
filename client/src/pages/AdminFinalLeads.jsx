import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";
import "./AdminFinalLeads.css";

function AdminFinalLeads() {
    const navigate = useNavigate();

    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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

    return (
        <div className="final-leads-page">
            <div className="final-leads-container">

                <header className="final-leads-header">
                    <div>
                        <p>ADMIN MANAGEMENT</p>
                        <h1>Final Leads</h1>
                        <span>All admin-approved customer leads.</span>
                    </div>

                    <button onClick={() => navigate("/admin/dashboard")}>
                        ← Back to Dashboard
                    </button>
                </header>

                <div className="final-leads-count">
                    <span>Total Approved Leads</span>
                    <h2>{leads.length}</h2>
                </div>

                {loading ? (
                    <p className="final-leads-message">Loading final leads...</p>
                ) : error ? (
                    <p className="final-leads-error">{error}</p>
                ) : leads.length === 0 ? (
                    <div className="final-leads-empty">
                        <h3>No Final Leads Yet</h3>
                        <p>Admin-approved leads will appear here.</p>
                    </div>
                ) : (
                    <div className="final-leads-list">
                        {leads.map((lead) => {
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
