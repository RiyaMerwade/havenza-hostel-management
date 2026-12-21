// ===== Leave Module - MySQL Connected =====

// Get today's date in local YYYY-MM-DD format
function getTodayDateLocal() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// Leave Module UI
function leaveModule() {
    const today = getTodayDateLocal();

    return `
        ${currentRole === "student" ? `
        <div class="card">
            <b>Apply for leave</b>

            <div class="g2">
                <div>
                    <label>From</label>
                    <input
                        type="date"
                        id="leaveFrom"
                        min="${today}"
                        onchange="updateLeaveToDate()"
                    >
                </div>

                <div>
                    <label>To</label>
                    <input
                        type="date"
                        id="leaveTo"
                        min="${today}"
                    >
                </div>
            </div>

            <label>Reason</label>
            <textarea
                id="leaveReason"
                placeholder="Enter leave reason"
            ></textarea>

            <button class="btn" onclick="applyLeave()">
                Apply Leave
            </button>
        </div>
        ` : ""}

        <div id="leaveDetails">
            <div class="card">Loading leave applications...</div>
        </div>
    `;
}


// Update the minimum selectable end date
function updateLeaveToDate() {
    const fromInput = document.getElementById("leaveFrom");
    const toInput = document.getElementById("leaveTo");

    if (!fromInput || !toInput) return;

    const today = getTodayDateLocal();
    const from = fromInput.value;

    // End date cannot be before today or the start date
    toInput.min = from && from > today ? from : today;

    // Clear end date if it is now invalid
    if (toInput.value && toInput.value < toInput.min) {
        toInput.value = "";
    }
}


// Authenticated API request
async function leaveRequest(url, options = {}) {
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
        throw new Error(result.message || "Leave request failed.");
    }

    return result;
}


// STUDENT: Apply for leave
async function applyLeave() {
    const from = document.getElementById("leaveFrom").value;
    const to = document.getElementById("leaveTo").value;

    const reason =
        document.getElementById("leaveReason").value.trim();

    const today = getTodayDateLocal();

    if (!from || !to || !reason) {
        alert("Please fill in both dates and the reason.");
        return;
    }

    // Prevent past dates
    if (from < today || to < today) {
        alert("Past dates are not allowed. Please select today or a future date.");
        return;
    }

    // End date must not be before start date
    if (to < from) {
        alert("The end date cannot be before the start date.");
        return;
    }

    try {
        const result = await leaveRequest("/api/leave", {
            method: "POST",
            body: JSON.stringify({
                from,
                to,
                reason
            })
        });

        alert(result.message);

        openLeave();

    } catch (error) {
        console.error("Apply leave error:", error);
        alert(error.message);
    }
}


// WARDEN: Approve or reject leave
async function decideLeave(id, status) {
    try {
        const result = await leaveRequest(
            `/api/leave/${id}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({ status })
            }
        );

        alert(result.message);

        await displayLeaves();

    } catch (error) {
        console.error("Decide leave error:", error);
        alert(error.message);
    }
}

// Format leave date as DD-MM-YYYY (Indian timezone)
function formatLeaveDate(value) {

    if (!value) return "";

    const raw = String(value);

    // Handle dates returned as YYYY-MM-DD
    const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (dateOnly) {
        return `${dateOnly[3]}-${dateOnly[2]}-${dateOnly[1]}`;
    }

    // Handle UTC timestamps returned by MySQL
    const date = new Date(raw);

    if (Number.isNaN(date.getTime())) {
        return raw;
    }

    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    }).format(date).replace(/\//g, "-");
}

// Display leave applications
async function displayLeaves() {
    const details = document.getElementById("leaveDetails");

    if (!details) return;

    details.innerHTML = `
        <div class="card">Loading leave applications...</div>
    `;

    try {
        const result = await leaveRequest("/api/leave");
        const leaves = result.leaves;

        if (leaves.length === 0) {
            details.innerHTML = `
                <div class="card">No leave applications yet.</div>
            `;
            return;
        }

        details.innerHTML = leaves.map(leave => `
            <div class="card">
                <div class="row">
                    <div>
                        <b>
                            ${currentRole === "warden"
                                ? safe(leave.name) + ": "
                                : ""}
                            ${safe(formatLeaveDate(leave.from))} to ${safe(formatLeaveDate(leave.to))}
                        </b>

                        <p>${safe(leave.reason)}</p>
                    </div>

                    ${chip(leave.status)}
                </div>

                ${currentRole === "warden" &&
                  leave.status === "Pending" ? `
                    <button class="btn small green"
                        onclick="decideLeave(${Number(leave.id)}, 'Approved')">
                        Approve
                    </button>

                    <button class="btn small red"
                        onclick="decideLeave(${Number(leave.id)}, 'Rejected')">
                        Reject
                    </button>
                ` : ""}
            </div>
        `).join("");

    } catch (error) {
        console.error("Display leave error:", error);

        details.innerHTML = `
            <div class="card">
                Unable to load leave applications: ${safe(error.message)}
            </div>
        `;
    }
}