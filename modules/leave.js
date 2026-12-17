
// ===== Leave Module - MySQL Connected =====

function leaveModule() {
    return `
        ${currentRole === "student" ? `
        <div class="card">
            <b>Apply for leave</b>

            <div class="g2">
                <div>
                    <label>From</label>
                    <input type="date" id="leaveFrom">
                </div>

                <div>
                    <label>To</label>
                    <input type="date" id="leaveTo">
                </div>
            </div>

            <label>Reason</label>
            <textarea id="leaveReason"
                placeholder="Enter leave reason"></textarea>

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

    if (!from || !to || !reason) {
        alert("Please fill in both dates and the reason.");
        return;
    }

    if (to < from) {
        alert("The end date is before the start date.");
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
                            ${safe(leave.from)} to ${safe(leave.to)}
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
