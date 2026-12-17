
// ============================================
// HAVENZA - SMART HOSTEL MANAGEMENT SYSTEM
// Main Frontend JavaScript
// ============================================


// ============================================
// 1. SHARED VARIABLES AND HELPERS
// ============================================

let currentUser = null;
let currentRole = "";

const API_BASE_URL = "http://localhost:5000";

const STUDENT_EMAIL_REGEX = /^[^\s@]+@kletech\.ac\.in$/i;
const WARDEN_EMAIL_REGEX = /^[^\s@]+@warden\.hostel\.com$/i;

function getEmailRole(email) {
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (WARDEN_EMAIL_REGEX.test(normalizedEmail)) {
        return "warden";
    }

    if (STUDENT_EMAIL_REGEX.test(normalizedEmail)) {
        return "student";
    }

    return null;
}

const view = document.getElementById("view");

function load(key) {
    try {
        return JSON.parse(localStorage.getItem(key)) || [];
    } catch (e) {
        return [];
    }
}

function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function safe(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function chip(status) {
    return `<span class="chip ${String(status).toLowerCase().replace(/[^a-z]/g, "")}">${safe(status)}</span>`;
}

function today() {
    return new Date().toLocaleDateString("en-CA");
}

function students() {
    return load("hostelUsers").filter(u => u.role === "student");
}


// ============================================
// 2. NAVIGATION
// ============================================

function setActiveNav(btn) {
    document.querySelectorAll("#nav button").forEach(b => {
        b.classList.toggle("active", b === btn);
    });
}

function goTo(key) {
    const btn = document.querySelector(
        `#nav button[data-go="${key}"]`
    );

    if (btn) {
        btn.click();
    }
}

document.getElementById("nav").addEventListener("click", function (e) {
    const btn = e.target.closest("button");

    if (btn) {
        setActiveNav(btn);
    }
});


// ============================================
// 3. LOGIN SCREEN
// ============================================

function showLogin() {

    currentUser = null;
    currentRole = "";

    localStorage.removeItem("hostelSession");
    localStorage.removeItem("hostelToken");
    localStorage.removeItem("hostelCurrentUser");

    document.body.classList.add("logged-out");

    document.getElementById("nav").hidden = true;
    document.getElementById("logoutBtn").hidden = true;
    document.getElementById("plateAvatar").hidden = true;

    document.getElementById("plateInfo").textContent = "Please login";

    view.innerHTML = `
        <div class="auth">

            <h2>Login</h2>

            <label>Email</label>
            <input type="email" id="lEmail">

            <label>Password</label>
            <input type="password" id="lPass">

            <button class="btn" onclick="login()">Login</button>

            <p id="msg" class="error"></p>

            <p class="mut">
                New user?
                <a href="#" onclick="showRegister(); return false;">
                    Register here
                </a>
            </p>

        </div>
    `;
}


// ============================================
// 4. REGISTRATION SCREEN
// ============================================

function showRegister() {

    view.innerHTML = `
        <div class="auth">

            <h2>Register</h2>

            <label>Full name</label>
            <input type="text" id="rName">

            <label>Email</label>
            <input type="email" id="rEmail" oninput="toggleFields()">

            <small class="mut">
                Students: use @kletech.ac.in | Wardens: use @warden.hostel.com
            </small>

            <p id="roleHint" class="mut"></p>

            <label>Phone number</label>
            <input
                type="tel"
                id="rPhone"
                maxlength="10"
                placeholder="10-digit mobile number"
            >

            <div id="studentFields" hidden>

                <label>USN</label>
                <input type="text" id="rUsn" placeholder="Enter your USN">

                <label>Branch</label>
                <select id="rBranch">
                    <option value="">Select Branch</option>
                    <option>CSE</option>
                    <option>ISE</option>
                    <option>ECE</option>
                    <option>EEE</option>
                    <option>Mechanical</option>
                    <option>Civil</option>
                    <option>Other</option>
                </select>

                <label>Year</label>
                <select id="rYear">
                    <option value="">Select Year</option>
                    <option>1st Year</option>
                    <option>2nd Year</option>
                    <option>3rd Year</option>
                    <option>4th Year</option>
                </select>

            </div>

            <div id="wardenFields" hidden>

                <label>Username</label>
                <input
                    type="text"
                    id="rUsername"
                    placeholder="Enter username"
                >

            </div>

            <label>Password (min 6 characters)</label>
            <input type="password" id="rPass">

            <label>Confirm password</label>
            <input type="password" id="rConfirm">

            <button class="btn" onclick="register()">Register</button>

            <p id="msg" class="error"></p>

            <p class="mut">
                Already registered?
                <a href="#" onclick="showLogin(); return false;">
                    Login
                </a>
            </p>

        </div>
    `;
}


// ============================================
// 5. REGISTRATION ROLE SELECTION
// ============================================

function toggleFields() {

    const email = document
        .getElementById("rEmail")
        .value.trim()
        .toLowerCase();

    const role = getEmailRole(email);
    const isStudent = role === "student";
    const isWarden = role === "warden";

    document.getElementById("studentFields").hidden = !isStudent;
    document.getElementById("wardenFields").hidden = !isWarden;

    const roleHint = document.getElementById("roleHint");

    if (isStudent) {
        roleHint.textContent = "Registering as: Student";
    } else if (isWarden) {
        roleHint.textContent = "Registering as: Warden";
    } else if (email.includes("@")) {
        roleHint.textContent =
            "Students must use @kletech.ac.in (wardens use @warden.hostel.com).";
    } else {
        roleHint.textContent = "";
    }
}


// ============================================
// 6. REGISTER USING BACKEND API
// ============================================

async function register() {

    const name = document.getElementById("rName").value.trim();

    const email = document
        .getElementById("rEmail")
        .value.trim()
        .toLowerCase();

    const phone = document.getElementById("rPhone").value.trim();

    const pass = document.getElementById("rPass").value;

    const confirm = document.getElementById("rConfirm").value;

    const msg = document.getElementById("msg");

    if (!name || !email || !phone || !pass || !confirm) {
        msg.textContent = "All fields are required.";
        return;
    }

    if (!/^[^\s@'"<>]+@[^\s@'"<>]+\.[^\s@'"<>]+$/.test(email)) {
        msg.textContent = "Enter a valid email.";
        return;
    }

    const role = getEmailRole(email);

    if (!role) {
        msg.textContent =
            "Only @kletech.ac.in student emails or @warden.hostel.com warden emails are allowed.";
        return;
    }

    if (!/^[6-9][0-9]{9}$/.test(phone)) {
        msg.textContent = "Enter a valid 10-digit phone number.";
        return;
    }

    if (pass.length < 6) {
        msg.textContent = "Password must be at least 6 characters.";
        return;
    }

    if (pass !== confirm) {
        msg.textContent = "Passwords do not match.";
        return;
    }

    let extra = {};

    if (role === "student") {

        const usn = document
            .getElementById("rUsn")
            .value.trim()
            .toUpperCase();

        const branch = document.getElementById("rBranch").value;

        const year = document.getElementById("rYear").value;

        if (!usn || !branch || !year) {
            msg.textContent = "Fill all student details.";
            return;
        }

        if (!/^[A-Z0-9]{8,15}$/.test(usn)) {
            msg.textContent =
                "Enter a valid USN (letters and numbers only).";
            return;
        }

        extra = { usn, branch, year };

    } else {

        const username = document
            .getElementById("rUsername")
            .value.trim();

        if (!/^[A-Za-z0-9_.]{4,20}$/.test(username)) {
            msg.textContent =
                "Username must be 4-20 characters (letters, numbers, _ or .).";
            return;
        }

        extra = { username };
    }

    const registerButton = document.querySelector(".auth button.btn");

    registerButton.disabled = true;

    msg.textContent = "Registering...";

    try {

        const response = await fetch(
            `${API_BASE_URL}/api/auth/register`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    name,
                    email,
                    phone,
                    password: pass,
                    ...extra
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            msg.textContent = result.message || "Registration failed.";
            return;
        }

        alert(
            result.message ||
            "Registration successful. Please login."
        );

        showLogin();

    } catch (error) {

        console.error("Registration error:", error);

        msg.textContent =
            "Cannot connect to Havenza server. Make sure the backend is running.";

    } finally {

        if (registerButton) {
            registerButton.disabled = false;
        }
    }
}


// ============================================
// 7. LOGIN USING BACKEND API
// ============================================

async function login() {

    const email = document
        .getElementById("lEmail")
        .value.trim()
        .toLowerCase();

    const pass = document.getElementById("lPass").value;

    const msg = document.getElementById("msg");

    if (!email || !pass) {
        msg.textContent = "Enter email and password.";
        return;
    }

    if (!getEmailRole(email)) {
        msg.textContent =
            "Only @kletech.ac.in student emails or @warden.hostel.com warden emails are allowed.";
        return;
    }

    const loginButton = document.querySelector(".auth button.btn");

    loginButton.disabled = true;

    msg.textContent = "Logging in...";

    try {

        const response = await fetch(
            `${API_BASE_URL}/api/auth/login`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email,
                    password: pass
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            msg.textContent =
                result.message || "Wrong email or password.";
            return;
        }

        // Save JWT token
        localStorage.setItem("hostelToken", result.token);

        // Save logged-in user
        localStorage.setItem(
            "hostelCurrentUser",
            JSON.stringify(result.user)
        );

        localStorage.setItem(
            "hostelSession",
            result.user.email
        );

        enter(result.user);

    } catch (error) {

        console.error("Login error:", error);

        msg.textContent =
            "Cannot connect to Havenza server. Make sure the backend is running.";

    } finally {

        if (loginButton) {
            loginButton.disabled = false;
        }
    }
}


// ============================================
// 8. LOGOUT
// ============================================

function logout() {
    showLogin();
}


// ============================================
// 9. ENTER DASHBOARD
// ============================================

function enter(user) {

    currentUser = user;
    currentRole = user.role;

    document.body.classList.remove("logged-out");

    document.getElementById("nav").hidden = false;
    document.getElementById("logoutBtn").hidden = false;

    // Generate avatar initials
    const initials = String(user.name || "?")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join("");

    const avatar = document.getElementById("plateAvatar");

    avatar.textContent = initials;
    avatar.hidden = false;

    if (user.role === "student") {

        document.getElementById("plateInfo").textContent =
            user.name + " (USN : " +
            (user.usn || "Not available") + ")";

    } else {

        document.getElementById("plateInfo").textContent =
            user.name + " (Warden)";
    }

    setActiveNav(
        document.querySelector('#nav button[data-go="home"]')
    );

    showHome();
}


// ============================================
// 10. DASHBOARD HELPERS
// ============================================

function greeting() {

    const h = new Date().getHours();

    if (h < 12) return "Good morning";

    if (h < 17) return "Good afternoon";

    return "Good evening";
}

function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
}


// ============================================
// 11. DASHBOARD HOME
// ============================================

async function showHome() {

    if (!currentUser) {
        showLogin();
        return;
    }

    const w = currentRole === "warden";

    const token = localStorage.getItem("hostelToken");

    const dateText = new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long"
    });

    const firstName = String(currentUser.name || "")
        .trim()
        .split(/\s+/)[0];

    const heading = `
        <p class="date">${dateText}</p>
        <h2>${greeting()}, ${safe(firstName)}</h2>
    `;

    // Dashboard loading screen
    view.innerHTML = `
        <div class="hero">
            <div>
                ${heading}
                <p class="summary">Loading your dashboard...</p>
            </div>
        </div>

        <div class="skel-row">
            <div class="skel"></div>
            <div class="skel"></div>
            <div class="skel"></div>
            <div class="skel"></div>
        </div>
    `;

    // Request data from Express backend
    async function dashboardRequest(endpoint) {

        const response = await fetch(
            `${API_BASE_URL}${endpoint}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Unable to load dashboard data."
            );
        }

        return data;
    }

    try {

        // Fetch four dashboard datasets simultaneously
        const [
            complaintData,
            leaveData,
            feeData,
            roomData
        ] = await Promise.all([

            dashboardRequest("/api/complaints"),

            dashboardRequest("/api/leave"),

            dashboardRequest("/api/fees"),

            dashboardRequest("/api/rooms")

        ]);

        const complaints = complaintData.complaints || [];

        const leaves = leaveData.leaves || [];

        const fees = feeData.fees || [];

        const rooms = roomData.rooms || [];


        // Count unresolved complaints
        const openComplaints = complaints.filter(
            c => c.status !== "Resolved"
        ).length;


        // Count pending leave applications
        const pendingLeave = leaves.filter(
            l => l.status === "Pending"
        ).length;


        // Count fee records with outstanding balance
        const unpaidFees = fees.filter(
            f => f.status !== "Paid"
        ).length;


        // Calculate available beds
        const availableBeds = rooms.reduce(
            (total, room) => total + Number(
                room.available ?? (
                    Number(room.cap) - Number(room.occupied)
                )
            ),
            0
        );


        // Calculate total beds
        const totalBeds = rooms.reduce(
            (total, room) => total + (Number(room.cap) || 0),
            0
        );


        // Calculate occupancy percentage
        const occupancy = totalBeds > 0
            ? Math.min(
                100,
                Math.max(
                    0,
                    Math.round(
                        ((totalBeds - availableBeds) / totalBeds) * 100
                    )
                )
            )
            : null;


        // Dashboard summary
        const todo = [];

        if (openComplaints) {
            todo.push(plural(openComplaints, "open complaint"));
        }

        if (pendingLeave) {
            todo.push(plural(pendingLeave, "pending leave request"));
        }

        if (unpaidFees) {
            todo.push(plural(unpaidFees, "unpaid fee record"));
        }

        const summary = todo.length
            ? (w ? "Needs attention: " : "You have ") +
              todo.join(", ") + "."
            : "Everything is up to date. Nothing needs attention right now.";


        // Dashboard statistics
        const stats = [

            {
                label: "Open complaints",
                value: openComplaints,
                icon: "🛠️",
                color: "#c8402f",
                go: "complaints"
            },

            {
                label: "Pending leave",
                value: pendingLeave,
                icon: "📝",
                color: "#f4a62a",
                go: "leave"
            },

            {
                label: "Unpaid fees",
                value: unpaidFees,
                icon: "💳",
                color: "#7c5cc4",
                go: "fees"
            },

            {
                label: "Beds available",
                value: availableBeds,
                icon: "🛏️",
                color: "#12877a",
                go: "rooms"
            }

        ];


        // Eight module shortcuts
        const tiles = [

            {
                go: "complaints",
                icon: "🛠️",
                name: "Complaints",
                desc: w
                    ? "Review and resolve issues"
                    : "Report or track an issue"
            },

            {
                go: "attendance",
                icon: "✅",
                name: "Attendance",
                desc: "Daily check-in records"
            },

            {
                go: "leave",
                icon: "🧳",
                name: "Leave",
                desc: w
                    ? "Approve or reject requests"
                    : "Apply for leave"
            },

            {
                go: "fees",
                icon: "💳",
                name: "Fees",
                desc: "Dues and payments"
            },

            {
                go: "mess",
                icon: "🍽️",
                name: "Mess",
                desc: "Menu and feedback"
            },

            {
                go: "rooms",
                icon: "🚪",
                name: "Rooms",
                desc: "Allotment and bed count"
            },

            {
                go: "notices",
                icon: "📌",
                name: "Notices",
                desc: "Latest announcements"
            },

            {
                go: "lostfound",
                icon: "🔎",
                name: "Lost & Found",
                desc: "Report or claim an item"
            }

        ];


        // Occupancy ring
        const ring = occupancy === null ? "" : `
            <div
                class="ring"
                style="--p:${occupancy}"
                role="img"
                aria-label="Hostel occupancy ${occupancy} percent"
            >
                <div>
                    <b>${occupancy}%</b>
                    <span>occupied</span>
                </div>
            </div>
        `;


        // Render complete dashboard
        view.innerHTML = `

            <div class="hero">

                <div>
                    ${heading}
                    <p class="summary">${safe(summary)}</p>
                </div>

                ${ring}

            </div>


            <h3 class="section-title">At a glance</h3>

            <div class="stats">

                ${stats.map(s => `

                    <button
                        class="stat"
                        style="--c:${s.color}"
                        onclick="goTo('${s.go}')"
                    >

                        <span class="ico">${s.icon}</span>

                        <span>
                            <span class="num">${s.value}</span>
                            <span class="lbl">${s.label}</span>
                        </span>

                    </button>

                `).join("")}

            </div>


            <h3 class="section-title">Jump to</h3>

            <div class="tiles">

                ${tiles.map(t => `

                    <button
                        class="tile"
                        onclick="goTo('${t.go}')"
                    >

                        <span class="t-ico">${t.icon}</span>

                        <b>${safe(t.name)}</b>

                        <span class="t-desc">
                            ${safe(t.desc)}
                        </span>

                    </button>

                `).join("")}

            </div>

        `;

    } catch (error) {

        console.error("Dashboard loading error:", error);

        const offline =
            error instanceof TypeError ||
            error.message === "Failed to fetch";

        view.innerHTML = `

            <div class="hero">

                <div>
                    ${heading}
                    <p class="summary">
                        We couldn't load your dashboard numbers.
                    </p>
                </div>

            </div>

            <div class="card">

                <b>
                    ${offline
                        ? "Can't reach the Havenza server"
                        : "Something went wrong"}
                </b>

                <p class="mut">
                    ${offline
                        ? "Start the backend and check that it is running at " +
                          safe(API_BASE_URL) + ", then try again."
                        : safe(error.message)}
                </p>

                <button class="btn" onclick="showHome()">
                    Retry
                </button>

            </div>

        `;
    }
}


// ============================================
// 12. COMPLAINTS MODULE
// ============================================

function openComplaints() {

    view.innerHTML = complaintsModule();

    displayComplaints();
}


// ============================================
// 13. ATTENDANCE MODULE
// ============================================

function openAttendance() {

    view.innerHTML = attendanceModule();

    displayAttendance();
}


// ============================================
// 14. LEAVE MODULE
// ============================================

function openLeave() {

    view.innerHTML = leaveModule();

    displayLeaves();
}


// ============================================
// 15. FEES MODULE
// ============================================

function openFees() {

    view.innerHTML = feesModule();

    loadFeeStudents();

    displayFees();
}


// ============================================
// 16. MESS MODULE
// ============================================

async function openMess() {

    view.innerHTML = messModule();

    await Promise.all([

        displayMessMenu(),

        displayMessFeedback()

    ]);
}


// ============================================
// 17. ROOMS MODULE
// ============================================

async function openRooms() {

    view.innerHTML = roomsModule();

    await displayRooms();
}


// ============================================
// 18. NOTICES MODULE
// ============================================

async function openNotices() {

    view.innerHTML = noticesModule();

    await displayNotices();
}


// ============================================
// 19. LOST AND FOUND MODULE
// ============================================

async function openLostFound() {

    view.innerHTML = lostFoundModule();

    await displayLostFound();
}


// ============================================
// 20. RESTORE LOGIN SESSION
// ============================================

window.onload = function () {

    const savedUser = localStorage.getItem("hostelCurrentUser");

    const token = localStorage.getItem("hostelToken");

    let user = null;

    try {

        user = savedUser
            ? JSON.parse(savedUser)
            : null;

    } catch (error) {

        user = null;
    }

    if (token && user) {

        enter(user);

    } else {

        localStorage.removeItem("hostelToken");

        localStorage.removeItem("hostelCurrentUser");

        localStorage.removeItem("hostelSession");

        showLogin();
    }
};
