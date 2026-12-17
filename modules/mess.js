
// Mess Module - MySQL API Integration

// Common API request helper
async function messRequest(endpoint, options = {}) {
    const token = localStorage.getItem("hostelToken");

    const response = await fetch(`${API_BASE_URL}/api/mess${endpoint}`, {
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

// Mess module interface
function messModule() {
    return `
        <div id="messDetails"></div>

        ${currentRole === "warden" ? `
        <div class="card">
            <b>Set today's menu</b>

            <label>Breakfast</label>
            <input type="text" id="messBreakfast" placeholder="Enter breakfast">

            <label>Lunch</label>
            <input type="text" id="messLunch" placeholder="Enter lunch">

            <label>Dinner</label>
            <input type="text" id="messDinner" placeholder="Enter dinner">

            <button class="btn" onclick="saveMessMenu()">
                Save mess menu
            </button>
        </div>
        ` : ""}

        ${currentRole === "student" ? `
        <div id="studentFeedbackForm"></div>
        ` : ""}

        <div id="feedbackDetails"></div>
    `;
}

// Open and load mess information
async function openMess() {
    view.innerHTML = messModule();

    await Promise.all([
        displayMessMenu(),
        displayMessFeedback()
    ]);
}

// WARDEN: Save today's menu
async function saveMessMenu() {
    const breakfast = document.getElementById("messBreakfast").value.trim();
    const lunch = document.getElementById("messLunch").value.trim();
    const dinner = document.getElementById("messDinner").value.trim();

    if (!breakfast || !lunch || !dinner) {
        alert("Please enter all three meals.");
        return;
    }

    try {
        await messRequest("/menu", {
            method: "POST",
            body: JSON.stringify({
                date: today(),
                breakfast,
                lunch,
                dinner
            })
        });

        alert("Mess menu saved successfully!");

        await openMess();

    } catch (error) {
        alert(error.message);
    }
}

// Display today's menu
async function displayMessMenu() {
    const details = document.getElementById("messDetails");

    if (!details) return;

    details.innerHTML = `<div class="card">Loading today's menu...</div>`;

    try {
        const data = await messRequest(`/menu?date=${encodeURIComponent(today())}`);
        const menu = data.menu;

        details.innerHTML = `
            <div class="card">
                <b>Today's menu</b>

                ${menu ? `
                    <p><b>Breakfast:</b> ${safe(menu.breakfast)}</p>
                    <p><b>Lunch:</b> ${safe(menu.lunch)}</p>
                    <p><b>Dinner:</b> ${safe(menu.dinner)}</p>
                ` : `
                    <p class="mut">
                        The warden has not posted today's menu yet.
                    </p>
                `}
            </div>
        `;

        // Fill the warden form with the existing menu
        if (currentRole === "warden" && menu) {
            document.getElementById("messBreakfast").value = menu.breakfast;
            document.getElementById("messLunch").value = menu.lunch;
            document.getElementById("messDinner").value = menu.dinner;
        }

    } catch (error) {
        details.innerHTML = `
            <div class="card">
                Unable to load today's menu: ${safe(error.message)}
            </div>
        `;
    }
}

// STUDENT: Submit today's feedback
async function submitMessFeedback() {
    const ratingElement = document.getElementById("messRating");
    const commentElement = document.getElementById("messFeedback");

    if (!ratingElement || !commentElement) return;

    const rating = Number(ratingElement.value);
    const comment = commentElement.value.trim();

    try {
        await messRequest("/feedback", {
            method: "POST",
            body: JSON.stringify({
                date: today(),
                rating,
                comment
            })
        });

        alert("Thank you! Your feedback has been submitted.");

        await openMess();

    } catch (error) {
        alert(error.message);
    }
}

// Display feedback form or feedback confirmation for student
async function displayStudentFeedback() {
    const form = document.getElementById("studentFeedbackForm");

    if (!form) return;

    try {
        const data = await messRequest(
            `/feedback?date=${encodeURIComponent(today())}`
        );

        if (data.feedback.length > 0) {
            form.innerHTML = `
                <div class="card">
                    You have rated today's meals. Thank you!
                </div>
            `;
        } else {
            form.innerHTML = `
                <div class="card">
                    <b>Rate today's meals</b>

                    <label>Rating</label>

                    <select id="messRating">
                        <option value="5">5 - Excellent</option>
                        <option value="4">4 - Good</option>
                        <option value="3">3 - Okay</option>
                        <option value="2">2 - Poor</option>
                        <option value="1">1 - Bad</option>
                    </select>

                    <label>Comment</label>

                    <textarea
                        id="messFeedback"
                        placeholder="Comment (optional)"
                    ></textarea>

                    <button class="btn" onclick="submitMessFeedback()">
                        Submit feedback
                    </button>
                </div>
            `;
        }

    } catch (error) {
        form.innerHTML = `
            <div class="card">
                Unable to load feedback form: ${safe(error.message)}
            </div>
        `;
    }
}

// WARDEN: Display all student feedback and average rating
async function displayMessFeedback() {
    if (currentRole === "student") {
        await displayStudentFeedback();
        return;
    }

    const details = document.getElementById("feedbackDetails");

    if (!details || currentRole !== "warden") return;

    details.innerHTML = `
        <div class="card">Loading student feedback...</div>
    `;

    try {
        const data = await messRequest(
            `/feedback?date=${encodeURIComponent(today())}`
        );

        const todays = data.feedback;

        const avg = todays.length
            ? (
                todays.reduce((sum, f) => sum + Number(f.rating), 0) /
                todays.length
            ).toFixed(1)
            : "–";

        details.innerHTML = `
            <div class="card">
                <b>Student feedback today</b>

                <p>
                    <b>Average rating:</b> ${avg} / 5
                </p>

                <p>
                    <b>Total responses:</b> ${todays.length}
                </p>

                ${todays.length
                    ? todays.map(f => `
                        <p>
                            ${"★".repeat(Number(f.rating))}
                            <b>${safe(f.name)}</b>:
                            ${safe(f.comment || "No comment")}
                        </p>
                    `).join("")
                    : `
                        <p class="mut">No feedback yet.</p>
                    `
                }
            </div>
        `;

    } catch (error) {
        details.innerHTML = `
            <div class="card">
                Unable to load student feedback: ${safe(error.message)}
            </div>
        `;
    }
}
