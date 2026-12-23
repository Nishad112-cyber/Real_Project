
import "./WorkerDashboard.css";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";

const RESPONSE_OPTIONS = [
    "Bussy",
    "Call Back ",
    "Incoming  Off",
    " Switched Off",
    " Not Reachable",
    "Call Not Responding",
    "Wrong Number",
    " Interested",
    " Not Interested"
];

const INTEREST_RESPONSES = [
    " Interested",
    " Not Interested"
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

function getWhatsAppUrl(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "#";
    const withCountryCode = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me{withCountryCode}`;
}

//jjj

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

        if (!window.confirm("Are you sure you want to submit these final details to Admin?")) {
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
        } catch (err) {
            alert(
                err.response?.data?.message ||
                "Unable to submit final details."
            );
        } finally {
            setSubmittingId(null);
        }
    };

}
export default WorkerDashboard;
