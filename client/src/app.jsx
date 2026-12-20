
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import WorkerDashboard from "./pages/WorkerDashboard";
import AdminLeads from "./pages/AdminLeads";
import AdminFinalLeads from "./pages/AdminFinalLeads";
import AddLead from "./pages/AddLead";

function App() {
    return (
        <BrowserRouter>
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
                    path="/admin/add-lead"
                    element={<AddLead />}
                />

                {/* Worker Routes */}
                <Route
                    path="/worker/dashboard"
                    element={<WorkerDashboard />}
                />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
