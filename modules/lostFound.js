
// ===== Lost & Found Module - MySQL API Integration =====

// Common API request helper
async function lostFoundRequest(endpoint, options = {}) {
    const token = localStorage.getItem("hostelToken");

    const response = await fetch(
        `${API_BASE_URL}/api/lost-found${endpoint}`,
        {
            ...options,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ===== Lost & Found Interface =====
function lostFoundModule() {
    return `
        <div class="card">
            <b>Report an item</b>

            <div class="g2">
                <div>
                    <label>Type</label>
                    <select id="lfType">
                        <option value="Lost">Lost</option>
                        <option value="Found">Found</option>
                    </select>
                </div>

                <div>
                    <label>Item</label>
                    <input
                        type="text"
                        id="lfItem"
                        placeholder="e.g. Blue water bottle"
                    >
                </div>
            </div>

            <label>Description and place</label>
            <textarea
                id="lfDescription"
                placeholder="Where was it lost or found?"
            ></textarea>

            <button class="btn" onclick="submitLostFound()">
                Post report
            </button>
        </div>

        <div id="lfDetails"></div>
    `;
}

// ===== Open Lost & Found =====
async function openLostFound() {
    view.innerHTML = lostFoundModule();
    await displayLostFound();
}

// ===== Submit a Lost or Found Report =====
async function submitLostFound() {
    const type = document.getElementById("lfType").value;
    const item = document.getElementById("lfItem").value.trim();
    const description = document.getElementById("lfDescription").value.trim();

    if (!item || !description) {
        alert("Enter the item and a description.");
        return;
    }

    try {
        await lostFoundRequest("/", {
            method: "POST",
            body: JSON.stringify({
                type,
                item,
                description
            })
        });

        alert("Report submitted successfully!");

        await openLostFound();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Mark an Item as Claimed =====
// Only the report owner or a warden can claim it.
async function claimItem(id) {
    if (!confirm("Mark this item as claimed?")) {
        return;
    }

    try {
        await lostFoundRequest(`/${id}/claim`, {
            method: "PATCH"
        });

        alert("Item marked as claimed.");

        await displayLostFound();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Display Lost and Found Reports =====
async function displayLostFound() {
    const details = document.getElementById("lfDetails");

    if (!details) return;

    details.innerHTML = `
        <div class="card">Loading lost and found reports...</div>
    `;

    try {
        const data = await lostFoundRequest("/");
        const reports = data.reports || [];

        if (reports.length === 0) {
            details.innerHTML = `
                <div class="card">No lost or found reports.</div>
            `;
            return;
        }

        details.innerHTML = reports.map(report => {
            const canClaim =
    report.status === "Active" &&
    (
        currentRole === "warden" ||
        Number(report.userId) === Number(currentUser.id)
    );

            return `
                <div class="card">
                    <div class="row">
                        <div>
                            <b>${safe(report.item)}</b>
                            ${chip(report.type)}

                            <p>${safe(report.description)}</p>

                            <small class="mut">
                                Posted by ${safe(report.name)}
                                · ${safe(report.date || "")}
                            </small>
                        </div>

                        ${chip(report.status)}
                    </div>

                    ${canClaim ? `
                        <button
                            class="btn small green"
                            onclick="claimItem(${report.id})"
                        >
                            Mark as claimed
                        </button>
                    ` : ""}
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Display lost and found error:", error);

        details.innerHTML = `
            <div class="card">
                Unable to load reports: ${safe(error.message)}
            </div>
        `;
    }
}
