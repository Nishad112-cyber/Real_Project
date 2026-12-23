
import { HashRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import WorkerDashboard from "./pages/WorkerDashboard";
import AdminLeads from "./pages/AdminLeads";
import AdminFinalLeads from "./pages/AdminFinalLeads";
import AddLead from "./pages/AddLead";


function RouteMemory() {
    const location = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem("token");
        const rawUser = localStorage.getItem("user");

        if (!token || !rawUser) return;

        let user = null;
        try {
            user = JSON.parse(rawUser);
        } catch (e) {
            return;
        }

        const defaultPage = user.role === "admin" ? "/admin/dashboard" : "/worker/dashboard";

        // Jab website dubara khule ("/") toh seedha last open page par le jaye
        if (location.pathname === "/") {
            const savedRoute = localStorage.getItem("lastVisitedRoute");
            navigate(savedRoute && savedRoute !== "/" ? savedRoute : defaultPage, { replace: true });
            return;
        }

        // Har page change ko yaad rakhe (bina Back button lock kiye)
        localStorage.setItem("lastVisitedRoute", location.pathname);
    }, [location.pathname, navigate]);

    return null;
}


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
