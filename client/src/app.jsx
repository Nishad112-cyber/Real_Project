import { HashRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import WorkerDashboard from "./pages/WorkerDashboard";
import AdminLeads from "./pages/AdminLeads";
import AdminFinalLeads from "./pages/AdminFinalLeads";
import AddLead from "./pages/AddLead";
import AdminCardDetails from "./pages/AdminCardDetails";

function App() {
    return (
       <HashRouter>
            <Routes>
                {/* Login */}
                <Route path="/" element={<Login />} />

                {/* Admin Routes */}
                <Route
                    path="/admin/dashboard"
                    element={<AdminDashboard />}
                />

                <Route
                    path="/admin/leads"
                    element={<AdminLeads />}
                />

                <Route
                    path="/admin/final-leads"
                    element={<AdminFinalLeads />}
                />

                <Route
                    path="/admin/total-leads"
                    element={<AdminCardDetails type="total" />}
                />

                <Route
                    path="/admin/pending-leads"
                    element={<AdminCardDetails type="pending" />}
                />

                <Route
                    path="/admin/workers"
                    element={<AdminCardDetails type="workers" />}
                />

                <Route
                    path="/admin/add-lead"
                    element={<AddLead />}
                />

                {/* Worker Routes */}
                <Route
                    path="/worker/dashboard"
                    element={<WorkerDashboard />}
                />
            </Routes>
        </HashRouter>
    );
}

export default App;
