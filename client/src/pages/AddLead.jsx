
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";

function AddLead() {
    const navigate = useNavigate();

    const [phone, setPhone] = useState("");
    const [firstMessage, setFirstMessage] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();

        setLoading(true);
        setMessage("");
        setError("");

        try {
            const response = await API.post("/leads", {
                phone,
                firstMessage
            });

            setMessage(response.data.message || "Lead created successfully!");

            setPhone("");
            setFirstMessage("");

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to create lead"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="add-lead-container">

            <h1>Add New Lead</h1>
            <p>Enter customer details below.</p>

            <form onSubmit={handleSubmit} className="add-lead-form">

                <label>Customer Phone Number</label>

                <input
                    type="tel"
                    placeholder="Enter mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    minLength={10}
                    maxLength={16}
                />

                <label>First Message</label>

                <textarea
                    placeholder="Enter customer's first message..."
                    value={firstMessage}
                    onChange={(e) => setFirstMessage(e.target.value)}
                    rows="5"
                />

                <button type="submit" disabled={loading}>
                    {loading ? "Creating Lead..." : "Create Lead"}
                </button>

            </form>

            {message && <p className="success-message">{message}</p>}
            {error && <p className="error-message">{error}</p>}

            <button
                className="back-button"
                onClick={() => navigate("/admin/dashboard")}
            >
                Back to Dashboard
            </button>

        </div>
    );
}

export default AddLead;
