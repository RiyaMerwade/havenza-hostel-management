
// ===== Notices Module - MySQL API Integration =====

// Common API request helper
async function noticesRequest(endpoint, options = {}) {
    const token = localStorage.getItem("hostelToken");

    const response = await fetch(`${API_BASE_URL}/api/notices${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ===== Notices Module Interface =====
function noticesModule() {
    return `
        ${currentRole === "warden" ? `
        <div class="card">
            <b>Post a notice</b>

            <label>Title</label>
            <input type="text" id="noticeTitle" placeholder="Enter notice title">

            <label>Message</label>
            <textarea id="noticeDescription" placeholder="Enter notice message"></textarea>

            <label>
                <input type="checkbox" id="noticePin" style="width:auto">
                Pin to top
            </label>

            <button class="btn" onclick="publishNotice()">
                Post notice
            </button>
        </div>
        ` : ""}

        <div id="noticeDetails"></div>
    `;
}

// ===== Open Notices =====
async function openNotices() {
    view.innerHTML = noticesModule();
    await displayNotices();
}

// ===== Warden: Publish Notice =====
async function publishNotice() {
    const title = document.getElementById("noticeTitle").value.trim();
    const description = document.getElementById("noticeDescription").value.trim();
    const pin = document.getElementById("noticePin").checked;

    if (!title || !description) {
        alert("Enter a title and a message.");
        return;
    }

    try {
        await noticesRequest("/", {
            method: "POST",
            body: JSON.stringify({
                title,
                description,
                pin
            })
        });

        alert("Notice published successfully!");

        await openNotices();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Warden: Delete Notice =====
async function deleteNotice(id) {
    if (!confirm("Delete this notice?")) {
        return;
    }

    try {
        await noticesRequest(`/${id}`, {
            method: "DELETE"
        });

        alert("Notice deleted successfully.");

        await displayNotices();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Display Notices =====
async function displayNotices() {
    const details = document.getElementById("noticeDetails");

    if (!details) return;

    details.innerHTML = `
        <div class="card">Loading notices...</div>
    `;

    try {
        const data = await noticesRequest("/");
        const notices = data.notices || [];

        if (notices.length === 0) {
            details.innerHTML = `
                <div class="card">No notices published.</div>
            `;
            return;
        }

        details.innerHTML = notices.map(notice => `
            <div class="card ${notice.pin ? "pinned" : ""}">
                <div class="row">
                    <b>${safe(notice.title)}</b>

                    ${currentRole === "warden" ? `
                        <button class="btn small red"
                            onclick="deleteNotice(${notice.id})">
                            Delete
                        </button>
                    ` : ""}
                </div>

                <p>${safe(notice.description)}</p>

                <small class="mut">
                    ${safe(notice.date || "")}
                    ${notice.pin ? " · Pinned" : ""}
                </small>
            </div>
        `).join("");

    } catch (error) {
        console.error("Display notices error:", error);

        details.innerHTML = `
            <div class="card">
                Unable to load notices: ${safe(error.message)}
            </div>
        `;
    }
}
