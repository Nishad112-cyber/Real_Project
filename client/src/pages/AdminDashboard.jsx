import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";

function AdminDashboard() {
    const navigate = useNavigate();

    const [dashboard, setDashboard] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    // Custom Date Calendar Filter states for Worker Performance
    const [showDateFilter, setShowDateFilter] = useState(false);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    // Add Worker Form states
    const [showAddWorker, setShowAddWorker] = useState(false);
    const [workerForm, setWorkerForm] = useState({ name: "", email: "", password: "" });
    const [creatingWorker, setCreatingWorker] = useState(false);
    const [blockingId, setBlockingId] = useState(null);
    const [deletingWorkerId, setDeletingWorkerId] = useState(null);

    const fetchDashboard = async (isInitial = false) => {
        if (isInitial) setLoading(true);

        try {
            const params = new URLSearchParams();
            if (startDate) params.append("startDate", startDate);
            if (endDate) params.append("endDate", endDate);

            const queryStr = params.toString() ? `?${params.toString()}` : "";
            const response = await API.get(`/admin/dashboard${queryStr}`);

            setDashboard(response.data.dashboard);
            if (isInitial) setError("");
        } catch (error) {
            if (isInitial) {
                setError(
                    error.response?.data?.message ||
                    "Unable to load dashboard"
                );
            }
        } finally {
            if (isInitial) setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboard(true);

        const interval = setInterval(() => {
            fetchDashboard(false);
        }, 8000);

        return () => clearInterval(interval);
    }, [startDate, endDate]);

    const handleCreateWorker = async (e) => {
        e.preventDefault();
        if (!workerForm.name.trim() || !workerForm.email.trim() || !workerForm.password.trim()) {
            alert("Please fill Name, Email and Password.");
            return;
        }

        setCreatingWorker(true);
        try {
            const res = await API.post("/admin/workers", workerForm);
            alert(res.data.message);
            setWorkerForm({ name: "", email: "", password: "" });
            setShowAddWorker(false);
            fetchDashboard(false);
        } catch (err) {
            alert(err.response?.data?.message || "Unable to create worker.");
        } finally {
            setCreatingWorker(false);
        }
    };

    const handleToggleBlock = async (worker) => {
        const actionText = worker.isBlocked ? "Unblock" : "Block";
        if (!window.confirm(`Are you sure you want to ${actionText} ${worker.name}?`)) {
            return;
        }

        setBlockingId(worker.workerId);
        try {
            const res = await API.put(`/admin/workers/${worker.workerId}/toggle-block`);
            alert(res.data.message);
            fetchDashboard(false);
        } catch (err) {
            alert(err.response?.data?.message || "Action failed.");
        } finally {
            setBlockingId(null);
        }
    };

    const handleDeleteWorker = async (worker) => {
        if (!window.confirm(`Are you sure you want to PERMANENTLY DELETE ${worker.name}? They will disappear forever until you add them again.`)) {
            return;
        }

        setDeletingWorkerId(worker.workerId);
        try {
            const res = await API.delete(`/admin/workers/${worker.workerId}`);
            alert(res.data.message);
            fetchDashboard(false);
        } catch (err) {
            alert(err.response?.data?.message || "Unable to delete worker.");
        } finally {
            setDeletingWorkerId(null);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/");
    };

    if (loading && !dashboard) {
        return <h2>Loading Dashboard...</h2>;
    }

    if (error && !dashboard) {
        return (
            <div>
                <p>{error}</p>
                <button onClick={handleLogout}>Logout</button>
            </div>
        );
    }

    const workers = dashboard?.workerStats || [];

    const maxTotal = Math.max(
        1,
        ...workers.map((worker) => worker.totalLeads)
    );

    return (
        <div className="dashboard-container">

            <header className="dashboard-header">
                <div>
                    <h1>Admin Dashboard</h1>
                    <p>Welcome, Admin</p>
                </div>

                <div className="header-actions">
                    <button onClick={() => setShowAddWorker((prev) => !prev)}>
                        {showAddWorker ? "Close Worker Form" : "+ Add Worker"}
                    </button>

                    <button onClick={() => navigate("/admin/add-lead")}>
                        Add New Lead
                    </button>

                    <button onClick={() => navigate("/admin/leads")}>
                        All Leads
                    </button>

                    <button onClick={handleLogout}>
                        Logout
                    </button>
                </div>
            </header>

            {/* Add Worker Form */}
            {showAddWorker && (
                <section className="workers-section" style={{ marginBottom: "20px" }}>
                    <h2>Create New Worker Account</h2>
                    <p style={{ marginBottom: "12px" }}>Worker can login anytime using this email and password.</p>
                    <form onSubmit={handleCreateWorker} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        <input
                            type="text"
                            placeholder="Worker Name"
                            value={workerForm.name}
                            onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
                            style={{ padding: "10px", borderRadius: "6px", border: "1px solid #ccc", flex: "1", minWidth: "180px" }}
                        />
                        <input
                            type="email"
                            placeholder="Worker Email"
                            value={workerForm.email}
                            onChange={(e) => setWorkerForm({ ...workerForm, email: e.target.value })}
                            style={{ padding: "10px", borderRadius: "6px", border: "1px solid #ccc", flex: "1", minWidth: "200px" }}
                        />
                        <input
                            type="text"
                            placeholder="Password"
                            value={workerForm.password}
                            onChange={(e) => setWorkerForm({ ...workerForm, password: e.target.value })}
                            style={{ padding: "10px", borderRadius: "6px", border: "1px solid #ccc", flex: "1", minWidth: "180px" }}
                        />
                        <button
                            type="submit"
                            disabled={creatingWorker}
                            style={{ padding: "10px 18px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                        >
                            {creatingWorker ? "Creating..." : "Create Worker"}
                        </button>
                    </form>
                </section>
            )}

            {/* Dashboard Summary - All 4 Cards Clickable */}
            <div className="stats-grid">

                <div
                    className="stat-card"
                    onClick={() => navigate("/admin/total-leads")}
                    style={{ cursor: "pointer" }}
                >
                    <h3>Total Leads</h3>
                    <h2>{dashboard.totalLeads}</h2>
                </div>

                <div
                    className="stat-card"
                    onClick={() => navigate("/admin/final-leads")}
                    style={{ cursor: "pointer" }}
                >
                    <h3>Final Leads</h3>
                    <h2>{dashboard.finalLeads}</h2>
                </div>

                <div
                    className="stat-card"
                    onClick={() => navigate("/admin/pending-leads")}
                    style={{ cursor: "pointer" }}
                >
                    <h3>Pending Leads</h3>
                    <h2>{dashboard.pendingLeads}</h2>
                </div>

                <div
                    className="stat-card"
                    onClick={() => navigate("/admin/workers")}
                    style={{ cursor: "pointer" }}
                >
                    <h3>Total Workers</h3>
                    <h2>{dashboard.totalWorkers}</h2>
                </div>

            </div>

            {/* Worker Performance */}
            <section className="workers-section">

                <div className="performance-header" style={{ flexWrap: "wrap", gap: "12px" }}>
                    <div>
                        <h2>Worker Performance</h2>
                        <p>
                            {startDate || endDate
                                ? `Showing data from ${startDate || "Beginning"} to ${endDate || "Today"}`
                                : "Compare worker performance by time period (All Time)."}
                        </p>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <button
                            type="button"
                            onClick={() => setShowDateFilter((prev) => !prev)}
                            style={{
                                padding: "8px 14px",
                                borderRadius: "6px",
                                border: "1px solid #cbd5e1",
                                backgroundColor: "#ffffff",
                                fontWeight: "600",
                                cursor: "pointer"
                            }}
                        >
                            📅 {showDateFilter ? "Hide Calendar" : "Customize Date"}
                        </button>

                        {showDateFilter && (
                            <div style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                backgroundColor: "#f8fafc",
                                padding: "6px 10px",
                                borderRadius: "8px",
                                border: "1px solid #e2e8f0",
                                flexWrap: "wrap"
                            }}>
                                <label style={{ fontSize: "13px", fontWeight: "500" }}>
                                    From:{" "}
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                                    />
                                </label>
                                <label style={{ fontSize: "13px", fontWeight: "500" }}>
                                    To:{" "}
                                    <input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                                    />
                                </label>
                                {(startDate || endDate) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStartDate("");
                                            setEndDate("");
                                        }}
                                        style={{
                                            padding: "4px 10px",
                                            borderRadius: "4px",
                                            border: "none",
                                            backgroundColor: "#ef4444",
                                            color: "#fff",
                                            fontSize: "12px",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {workers.length === 0 ? (
                    <p>No worker performance data available.</p>
                ) : (
                    <>
                        {/* Worker Cards */}
                        <div className="workers-grid">

                            {workers.map((worker) => (
                                <div
                                    className="worker-card"
                                    key={worker.workerId}
                                    style={{ opacity: worker.isBlocked ? 0.75 : 1 }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                                        <h3>{worker.name}</h3>
                                        <div style={{ display: "flex", gap: "6px" }}>
                                            <button
                                                type="button"
                                                disabled={blockingId === worker.workerId}
                                                onClick={() => handleToggleBlock(worker)}
                                                style={{
                                                    backgroundColor: worker.isBlocked ? "#dcfce7" : "#fee2e2",
                                                    color: worker.isBlocked ? "#166534" : "#dc2626",
                                                    border: `1px solid ${worker.isBlocked ? "#86efac" : "#fca5a5"}`,
                                                    borderRadius: "6px",
                                                    padding: "4px 10px",
                                                    fontSize: "12px",
                                                    fontWeight: "600",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                {blockingId === worker.workerId
                                                    ? "..."
                                                    : worker.isBlocked
                                                        ? "Unblock"
                                                        : "Block"}
                                            </button>

                                            <button
                                                type="button"
                                                disabled={deletingWorkerId === worker.workerId}
                                                onClick={() => handleDeleteWorker(worker)}
                                                style={{
                                                    backgroundColor: "#991b1b",
                                                    color: "#ffffff",
                                                    border: "1px solid #7f1d1d",
                                                    borderRadius: "6px",
                                                    padding: "4px 10px",
                                                    fontSize: "12px",
                                                    fontWeight: "600",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                {deletingWorkerId === worker.workerId ? "..." : "Delete"}
                                            </button>
                                        </div>
                                    </div>
                                    <p>{worker.email} {worker.isBlocked && <strong style={{ color: "#dc2626" }}>(Blocked)</strong>}</p>

                                    <div className="worker-stats">
                                        <p>Total: {worker.totalLeads}</p>
                                        <p>Final: {worker.finalLeads}</p>
                                        <p>Pending: {worker.pendingLeads}</p>
                                        <p>Remaining: {worker.remainingLeads}</p>
                                        <p>Conversion: {worker.conversionRate}%</p>
                                    </div>
                                </div>
                            ))}

                        </div>

                        {/* Performance Graph */}
                        <div className="performance-chart">
                            <h2>Worker Performance Graph</h2>

                            <div className="chart-legend">
                                <span className="legend-final">Final</span>
                                <span className="legend-pending">Pending</span>
                                <span className="legend-remaining">Remaining</span>
                            </div>

                            {workers.map((worker) => (
                                <div
                                    className="performance-bar-row"
                                    key={worker.workerId}
                                >
                                    <div className="performance-worker-name">
                                        {worker.name}
                                    </div>

                                    <div className="performance-bar">
                                        <div
                                            className="bar-final"
                                            style={{
                                                width: `${(worker.finalLeads / maxTotal) * 100}%`
                                            }}
                                            title={`Final: ${worker.finalLeads}`}
                                        />

                                        <div
                                            className="bar-pending"
                                            style={{
                                                width: `${(worker.pendingLeads / maxTotal) * 100}%`
                                            }}
                                            title={`Pending: ${worker.pendingLeads}`}
                                        />

                                        <div
                                            className="bar-remaining"
                                            style={{
                                                width: `${(worker.remainingLeads / maxTotal) * 100}%`
                                            }}
                                            title={`Remaining: ${worker.remainingLeads}`}
                                        />
                                    </div>

                                    <strong>{worker.totalLeads}</strong>
                                </div>
                            ))}
                        </div>
                    </>
                )}

            </section>

        </div>
    );
}

export default AdminDashboard;
