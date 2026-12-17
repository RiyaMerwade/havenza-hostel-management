
// ===== Attendance Module - MySQL Connected =====

function attendanceModule() {
    return `
        <div class="card">
            <h2>Attendance</h2>
            <p class="mut">
                ${currentRole === "warden"
                    ? "Mark today's attendance for each student."
                    : "Your attendance record. The warden marks it daily."}
            </p>
        </div>

        <div id="attendanceDetails">
            <div class="card">Loading attendance...</div>
        </div>
    `;
}


// Authenticated API request
async function attendanceRequest(url, options = {}) {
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
        throw new Error(result.message || "Attendance request failed.");
    }

    return result;
}


// WARDEN: Mark attendance
async function markAttendance(studentId, status) {
    try {
        const result = await attendanceRequest(
            `/api/attendance/${studentId}`,
            {
                method: "POST",
                body: JSON.stringify({ status })
            }
        );

        await displayAttendance();

    } catch (error) {
        console.error("Mark attendance error:", error);
        alert(error.message);
    }
}


// Display attendance
async function displayAttendance() {
    const box = document.getElementById("attendanceDetails");

    if (!box) return;

    box.innerHTML = `<div class="card">Loading attendance...</div>`;

    try {
        const result = await attendanceRequest("/api/attendance");
        const all = result.attendance;
        const t = today();

        // WARDEN VIEW
        if (currentRole === "warden") {
            const studentResult = await attendanceRequest(
                "/api/attendance/students"
            );

            const studentList = studentResult.students;

            const rows = studentList.map(student => {
                const record = all.find(
                    a => a.studentId === student.id && a.date === t
                );

                return `
                    <tr>
                        <td>${safe(student.name)}</td>

                        <td>
                            ${record
                                ? chip(record.status)
                                : '<span class="mut">Not marked</span>'}
                        </td>

                        <td>
                            <button class="btn small green"
                                onclick="markAttendance(${student.id}, 'Present')">
                                Present
                            </button>

                            <button class="btn small red"
                                onclick="markAttendance(${student.id}, 'Absent')">
                                Absent
                            </button>
                        </td>
                    </tr>
                `;
            }).join("");

            box.innerHTML = `
                <div class="card">
                    <b>Today: ${t}</b>

                    ${rows
                        ? `
                            <table>
                                <tr>
                                    <th>Student</th>
                                    <th>Status</th>
                                    <th>Mark</th>
                                </tr>
                                ${rows}
                            </table>
                        `
                        : '<p class="mut">No students registered yet.</p>'}
                </div>
            `;

            return;
        }

        // STUDENT VIEW
        const mine = all.filter(
            a => a.studentId === currentUser.id
        );

        const present = mine.filter(
            a => a.status === "Present"
        ).length;

        const pct = mine.length
            ? Math.round(present / mine.length * 100)
            : 0;

        box.innerHTML = `
            <div class="card">
                <b>${pct}% present</b>

                <span class="mut">
                    (${present} of ${mine.length} days)
                </span>

                ${mine.length && pct < 75
                    ? '<span class="chip absent">Below 75%</span>'
                    : ""}

                <div class="bar">
                    <div style="width:${pct}%"></div>
                </div>
            </div>

            <div class="card">
                <b>My records</b>

                ${mine.length
                    ? `
                        <table>
                            <tr>
                                <th>Date</th>
                                <th>Status</th>
                            </tr>

                            ${mine.map(a => `
                                <tr>
                                    <td>${safe(a.date)}</td>
                                    <td>${chip(a.status)}</td>
                                </tr>
                            `).join("")}
                        </table>
                    `
                    : '<p class="mut">Nothing marked yet.</p>'}
            </div>
        `;

    } catch (error) {
        console.error("Display attendance error:", error);

        box.innerHTML = `
            <div class="card">
                Unable to load attendance: ${safe(error.message)}
            </div>
        `;
    }
}
