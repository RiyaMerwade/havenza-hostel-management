
// ===== Rooms Module - MySQL API Integration =====

// Common API request helper
async function roomsRequest(endpoint, options = {}) {
    const token = localStorage.getItem("hostelToken");

    const response = await fetch(`${API_BASE_URL}/api/rooms${endpoint}`, {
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

// ===== Rooms Module Interface =====
function roomsModule() {
    return `
        <div id="roomSummary"></div>

        ${currentRole === "warden" ? `
        <div class="card">
            <b>Add a room</b>

            <div class="g2">
                <div>
                    <label>Room number</label>
                    <input type="text" id="roomNumber" placeholder="e.g. 101">
                </div>

                <div>
                    <label>Floor</label>
                    <select id="roomFloor">
                        <option value="">Select floor</option>
                        <option value="Ground Floor">Ground Floor</option>
                        <option value="1st Floor">1st Floor</option>
                        <option value="2nd Floor">2nd Floor</option>
                        <option value="3rd Floor">3rd Floor</option>
                        <option value="4th Floor">4th Floor</option>
                        <option value="5th Floor">5th Floor</option>
                    </select>
                </div>

                <div>
                    <label>Capacity (Beds)</label>
                    <input type="number" id="roomCap" min="1" max="6" value="2">
                </div>
            </div>

            <button class="btn" onclick="addRoom()">Add room</button>
        </div>

        <div id="roomRequests"></div>
        ` : ""}

        <div id="roomDetails"></div>
    `;
}

// ===== Open Rooms =====
async function openRooms() {
    view.innerHTML = roomsModule();
    await displayRooms();
}

// ===== Warden: Add Room =====
async function addRoom() {
    const number = document.getElementById("roomNumber").value.trim();
    const floor = document.getElementById("roomFloor").value;
    const cap = Number(document.getElementById("roomCap").value);

    if (!number || !floor || !cap || cap < 1 || cap > 6) {
        alert("Enter room number, floor and valid capacity.");
        return;
    }

    try {
        await roomsRequest("/", {
            method: "POST",
            body: JSON.stringify({
                number,
                floor,
                cap
            })
        });

        alert("Room added successfully!");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Student: Request a Room =====
async function requestRoom(roomId) {
    try {
        await roomsRequest("/requests", {
            method: "POST",
            body: JSON.stringify({ roomId })
        });

        alert("Room request sent to the warden.");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Warden: Approve Room Request =====
async function approveRoomRequest(requestId) {
    try {
        await roomsRequest(`/requests/${requestId}/status`, {
            method: "PATCH",
            body: JSON.stringify({
                status: "Approved"
            })
        });

        alert("Room request approved and bed allotted.");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Warden: Reject Room Request =====
async function rejectRoomRequest(requestId) {
    try {
        await roomsRequest(`/requests/${requestId}/status`, {
            method: "PATCH",
            body: JSON.stringify({
                status: "Rejected"
            })
        });

        alert("Room request rejected.");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Warden: Manual Bed Allotment =====
async function allotRoom(roomId) {
    const select = document.getElementById("allot" + roomId);
    const studentId = Number(select.value);

    if (!studentId) {
        alert("Select a student.");
        return;
    }

    try {
        await roomsRequest(`/${roomId}/allot`, {
            method: "POST",
            body: JSON.stringify({ studentId })
        });

        alert("Bed allotted successfully.");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Warden: Vacate Bed =====
async function vacateRoom(roomId, studentId) {
    if (!confirm("Are you sure you want to vacate this bed?")) {
        return;
    }

    try {
        await roomsRequest(
            `/${roomId}/occupants/${studentId}`,
            { method: "DELETE" }
        );

        alert("Bed vacated successfully.");

        await openRooms();

    } catch (error) {
        alert(error.message);
    }
}

// ===== Display Rooms =====
async function displayRooms() {
    const summary = document.getElementById("roomSummary");
    const details = document.getElementById("roomDetails");
    const requestBox = document.getElementById("roomRequests");

    if (!details) return;

    details.innerHTML = `<div class="card">Loading rooms...</div>`;

    try {
        // Fetch rooms and requests from MySQL
        const [roomData, requestData] = await Promise.all([
            roomsRequest("/"),
            roomsRequest("/requests")
        ]);

        const rooms = roomData.rooms || [];
        const requests = requestData.requests || [];
        const w = currentRole === "warden";

        // Fetch registered students for manual allotment
        let studentList = [];

        if (w) {
            const studentResponse = await fetch(
                `${API_BASE_URL}/api/attendance/students`,
                {
                    headers: {
                        Authorization: `Bearer ${localStorage.getItem("hostelToken")}`
                    }
                }
            );

            const studentData = await studentResponse.json();

            if (!studentResponse.ok) {
                throw new Error(
                    studentData.message || "Unable to fetch students."
                );
            }

            studentList = studentData.students || [];
        }

        // Calculate room availability
        const free = rooms.reduce(
            (total, room) => total + Number(room.available),
            0
        );

        // Find current student's room
        const mine = rooms.find(room =>
            (room.occ || []).some(person =>
                Number(person.studentId) === Number(currentUser.id)
            )
        );

        // Find students without an allocated room
        const allocatedIds = rooms.flatMap(room =>
            (room.occ || []).map(person => Number(person.studentId))
        );

        const waiting = studentList.filter(student =>
            !allocatedIds.includes(Number(student.id))
        );

        // ===== Room Summary =====
        if (summary) {
            summary.innerHTML = `
                <div class="card">
                    <b>${free} beds available</b>

                    ${!w ? (
                        mine
                            ? `<span class="mut">
                                · Your room: ${safe(mine.number)}
                                · Floor: ${safe(mine.floor)}
                              </span>`
                            : `<span class="mut">
                                · No room allotted to you yet
                              </span>`
                    ) : ""}
                </div>
            `;
        }

        // ===== Warden: Pending Room Requests =====
        if (w && requestBox) {
            const pendingRequests = requests.filter(
                request => request.status === "Pending"
            );

            requestBox.innerHTML = `
                <div class="card">
                    <h3>
                        Room Requests
                        ${pendingRequests.length
                            ? `(${pendingRequests.length})`
                            : ""}
                    </h3>

                    ${pendingRequests.length
                        ? pendingRequests.map(request => `
                            <div class="card">
                                <b>${safe(request.studentName)}</b>

                                <p>
                                    <b>Requested room:</b>
                                    ${safe(request.roomNumber)}
                                </p>

                                <p>
                                    <b>Floor:</b>
                                    ${safe(request.floor)}
                                </p>

                                <p class="mut">
                                    Requested on:
                                    ${safe(request.date || "")}
                                </p>

                                <div class="row">
                                    <button class="btn small"
                                        onclick="approveRoomRequest(${request.id})">
                                        Approve
                                    </button>

                                    <button class="btn small red"
                                        onclick="rejectRoomRequest(${request.id})">
                                        Reject
                                    </button>
                                </div>
                            </div>
                        `).join("")
                        : `<p class="mut">No pending room requests.</p>`
                    }
                </div>
            `;
        }

        // ===== Room Details =====
        if (rooms.length === 0) {
            details.innerHTML = `
                <div class="card">No rooms added yet.</div>
            `;
            return;
        }

        // ===== Room Cards =====
        details.innerHTML = rooms.map(room => {
            const occupied = Number(room.occupied);
            const available = Number(room.available);

            // Display students occupying the room
            const people = (room.occ || []).map(person => `
                <div class="row">
                    <span>${safe(person.name)}</span>

                    ${w ? `
                        <button class="btn small red"
                            onclick="vacateRoom(
                                ${room.id},
                                ${person.studentId}
                            )">
                            Vacate
                        </button>
                    ` : ""}
                </div>
            `).join("");

            // Check student's existing room allocation
            const hasRoom = Boolean(mine);

            // FIX: Check pending requests for THIS student only
            const hasPendingRequest = requests.some(request =>
                request.status === "Pending" &&
                Number(request.studentId) === Number(currentUser.id)
            );

            // Student room request button
            const studentRequestButton =
                !w && available > 0 && !hasRoom && !hasPendingRequest
                    ? `
                        <button class="btn small"
                            onclick="requestRoom(${room.id})">
                            Request Room
                        </button>
                    `
                    : "";

            // Warden manual allotment
            const allot = w && available > 0 && waiting.length
                ? `
                    <select id="allot${room.id}">
                        <option value="">Select student</option>

                        ${waiting.map(student => `
                            <option value="${student.id}">
                                ${safe(student.name)}
                                (${safe(student.usn || "")})
                            </option>
                        `).join("")}
                    </select>

                    <button class="btn small"
                        onclick="allotRoom(${room.id})">
                        Allot bed
                    </button>
                `
                : "";

            return `
                <div class="card">
                    <div class="row">
                        <b>Room ${safe(room.number)}</b>
                        ${chip(available > 0 ? "Available" : "Full")}
                    </div>

                    <p>
                        <b>Floor:</b>
                        ${safe(room.floor)}
                    </p>

                    <p>
                        <b>Capacity:</b>
                        ${room.cap} beds
                    </p>

                    <p>
                        <b>Availability:</b>
                        ${available} beds
                    </p>

                    <p class="mut">
                        ${occupied} occupied / ${room.cap} total beds
                    </p>

                    ${people}

                    ${studentRequestButton}

                    ${allot}
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Display rooms error:", error);

        details.innerHTML = `
            <div class="card">
                Unable to load rooms: ${safe(error.message)}
            </div>
        `;
    }
}
