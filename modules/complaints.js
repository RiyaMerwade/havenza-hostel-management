
// ===== Complaints Module - MySQL Connected =====

function complaintsModule() {
    return `
        ${currentRole === "student" ? `
        <div class="card">
            <b>Raise a complaint</b>

            <select id="complaintType">
                <option>Plumbing</option>
                <option>Electrical</option>
                <option>Cleaning</option>
                <option>Room Maintenance</option>
                <option>Other</option>
            </select>

            <textarea id="complaintDescription"
                placeholder="Describe the problem"></textarea>

            <button class="btn" onclick="submitComplaint()">
                Submit complaint
            </button>
        </div>
        ` : ""}

        <div id="complaintList">
            <div class="card">Loading complaints...</div>
        </div>
    `;
}


// Authenticated API request helper
async function complaintRequest(url, options = {}) {
    const token = localStorage.getItem("hostelToken");

    const response = await fetch(`${API_BASE_URL}${url}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || "Request failed.");
    }

    return result;
}


// Student: Submit complaint
async function submitComplaint() {
    const type = document.getElementById("complaintType").value;
    const description =
        document.getElementById("complaintDescription").value.trim();

    if (!description) {
        alert("Please describe the problem.");
        return;
    }

    try {
        const result = await complaintRequest("/api/complaints", {
            method: "POST",
            body: JSON.stringify({ type, description })
        });

        document.getElementById("complaintDescription").value = "";

        alert(result.message);

        await displayComplaints();

    } catch (error) {
        console.error("Submit complaint error:", error);
        alert(error.message);
    }
}


// Student and Warden: Display complaints
async function displayComplaints() {
    const list = document.getElementById("complaintList");

    if (!list) return;

    list.innerHTML = `<div class="card">Loading complaints...</div>`;

    try {
        const result = await complaintRequest("/api/complaints");
        const complaints = result.complaints;

        if (complaints.length === 0) {
            list.innerHTML = `
                <div class="card">No complaints submitted.</div>
            `;
            return;
        }

        list.innerHTML = complaints.map(complaint => `
            <div class="card">
                <div class="row">
                    <div>
                        <b>${safe(complaint.type)}</b>

                        ${currentRole === "warden"
                            ? `<span class="mut">by ${safe(complaint.name)}</span>`
                            : ""}
                    </div>

                    ${chip(complaint.status)}
                </div>

                <p>${safe(complaint.description)}</p>

                <small class="mut">${safe(complaint.date)}</small>

                ${currentRole === "warden" &&
                  complaint.status !== "Resolved" ? `
                    <div>
                        <button class="btn small"
                            onclick="updateComplaint(${Number(complaint.id)})">
                            ${complaint.status === "Pending"
                                ? "Start work"
                                : "Mark resolved"}
                        </button>
                    </div>
                ` : ""}
            </div>
        `).join("");

    } catch (error) {
        console.error("Display complaints error:", error);

        list.innerHTML = `
            <div class="card">
                Unable to load complaints: ${safe(error.message)}
            </div>
        `;
    }
}


// Warden: Update complaint status
async function updateComplaint(id) {
    try {
        const result = await complaintRequest("/api/complaints");

        const complaint = result.complaints.find(c => c.id === id);

        if (!complaint) {
            alert("Complaint not found.");
            return;
        }

        const newStatus = complaint.status === "Pending"
            ? "In Progress"
            : "Resolved";

        await complaintRequest(`/api/complaints/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: newStatus })
        });

        await displayComplaints();

    } catch (error) {
        console.error("Update complaint error:", error);
        alert(error.message);
    }
}
