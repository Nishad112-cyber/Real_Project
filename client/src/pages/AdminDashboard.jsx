
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";

function AdminDashboard() {
    const navigate = useNavigate();

    const [dashboard, setDashboard] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [period, setPeriod] = useState("all");

        useEffect(() => {
        const fetchDashboard = async (isInitial = false) => {
            if (isInitial) setLoading(true);

            try {
                const response = await API.get(
                    `/admin/dashboard?period=${period}`
                );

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

        // Pehli baar turant load karein
        fetchDashboard(true);

        // Har 8 second mein silent auto-update
        const interval = setInterval(() => {
            fetchDashboard(false);
        }, 8000);

        return () => clearInterval(interval);
    }, [period]);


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

            {/* Dashboard Summary */}
            <div className="stats-grid">

                <div className="stat-card">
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

                <div className="stat-card">
                    <h3>Pending Leads</h3>
                    <h2>{dashboard.pendingLeads}</h2>
                </div>

                <div className="stat-card">
                    <h3>Total Workers</h3>
                    <h2>{dashboard.totalWorkers}</h2>
                </div>

            </div>

            {/* Worker Performance */}
            <section className="workers-section">

                <div className="performance-header">
                    <div>
                        <h2>Worker Performance</h2>
                        <p>Compare worker performance by time period.</p>
                    </div>

                    <select
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                    >
                        <option value="all">All Time</option>
                        <option value="day">Today</option>
                        <option value="week">This Week</option>
                        <option value="month">This Month</option>
                    </select>
                </div>

                {loading && <p>Updating performance...</p>}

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
                                >
                                    <h3>{worker.name}</h3>
                                    <p>{worker.email}</p>

                                    <div className="worker-stats">
                                        <p>
                                            Total: {worker.totalLeads}
                                        </p>

                                        <p>
                                            Final: {worker.finalLeads}
                                        </p>

                                        <p>
                                            Pending: {worker.pendingLeads}
                                        </p>

                                        <p>
                                            Remaining: {worker.remainingLeads}
                                        </p>

                                        <p>
                                            Conversion: {worker.conversionRate}%
                                        </p>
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
