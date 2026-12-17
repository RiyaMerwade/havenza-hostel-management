
// ===== Fees Module - MySQL Connected =====

function feesModule() {
    return `
        <div id="feeSummary"></div>

        ${currentRole === "warden" ? `
        <div class="card">
            <b>Add or update a fee for a student</b>

            <label>Student</label>
            <select id="feeStudent">
                <option value="">Loading students...</option>
            </select>

            <label>Description</label>
            <input type="text" id="feeDesc" placeholder="e.g. mess fees">

            <div class="g2">
                <div>
                    <label>Total Fee (₹)</label>
                    <input type="number" id="feeAmount" min="1">
                </div>
                <div>
                    <label>Due date</label>
                    <input type="date" id="feeDue">
                </div>
            </div>

            <button class="btn" onclick="addFee()">Add / Update fee</button>
        </div>
        ` : ""}

        <div id="feeDetails">
            <div class="card">Loading fee records...</div>
        </div>
    `;
}


// Authenticated API request
async function feeRequest(url, options = {}) {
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
        throw new Error(result.message || "Fee request failed.");
    }

    return result;
}


// WARDEN: Load students into dropdown
async function loadFeeStudents() {
    const dropdown = document.getElementById("feeStudent");

    if (!dropdown) return;

    try {
        const result = await feeRequest("/api/fees/students");

        if (!result.students.length) {
            dropdown.innerHTML = `<option value="">No students registered</option>`;
            return;
        }

        dropdown.innerHTML = `
            <option value="">Select student</option>
            ${result.students.map(student => `
                <option value="${student.id}">
                    ${safe(student.name)} (${safe(student.email)})
                </option>
            `).join("")}
        `;

    } catch (error) {
        console.error("Load fee students error:", error);
        dropdown.innerHTML = `<option value="">Unable to load students</option>`;
    }
}


// WARDEN: Add or update fee
async function addFee() {
    const studentId = document.getElementById("feeStudent").value;
    const desc = document.getElementById("feeDesc").value.trim();
    const amount = Number(document.getElementById("feeAmount").value);
    const due = document.getElementById("feeDue").value;

    if (!studentId) {
        alert("Please select a student.");
        return;
    }

    if (!desc || !Number.isFinite(amount) || amount <= 0 || !due) {
        alert("Enter a description, valid amount and due date.");
        return;
    }

    try {
        const result = await feeRequest("/api/fees", {
            method: "POST",
            body: JSON.stringify({
                studentId,
                desc,
                amount,
                due
            })
        });

        alert(result.message);

        document.getElementById("feeDesc").value = "";
        document.getElementById("feeAmount").value = "";
        document.getElementById("feeDue").value = "";

        await displayFees();

    } catch (error) {
        console.error("Add fee error:", error);
        alert(error.message);
    }
}


// Record partial or full payment
async function payFee(id) {
    try {
        const result = await feeRequest("/api/fees");

        const fee = result.fees.find(f => f.id === id);

        if (!fee) {
            alert("Fee record not found.");
            return;
        }

        const balance = fee.amount - fee.paidAmount;

        if (currentRole === "student" &&
            !confirm("Confirm that you want to record this payment?")) {
            return;
        }

        const input = prompt(
            "Enter payment amount (₹). Remaining due: ₹" +
            balance.toLocaleString("en-IN")
        );

        if (input === null) return;

        const payment = Number(input);

        if (!Number.isFinite(payment) || payment <= 0) {
            alert("Enter a valid payment amount.");
            return;
        }

        if (payment > balance) {
            alert("Payment cannot exceed remaining due ₹" +
                balance.toLocaleString("en-IN"));
            return;
        }

        const paymentResult = await feeRequest(
            `/api/fees/${id}/payments`,
            {
                method: "POST",
                body: JSON.stringify({ amount: payment })
            }
        );

        alert(
            `${paymentResult.message}\n` +
            `Receipt: ${paymentResult.receipt}`
        );

        await displayFees();

    } catch (error) {
        console.error("Payment error:", error);
        alert(error.message);
    }
}


// Display fee records and summary
async function displayFees() {
    const summary = document.getElementById("feeSummary");
    const details = document.getElementById("feeDetails");

    if (!details) return;

    details.innerHTML = `<div class="card">Loading fee records...</div>`;

    try {
        const result = await feeRequest("/api/fees");
        const fees = result.fees;

        const paid = fees.reduce(
            (total, fee) => total + fee.paidAmount, 0
        );

        const due = fees.reduce(
            (total, fee) => total + (fee.amount - fee.paidAmount), 0
        );

        if (summary) {
            summary.innerHTML = `
                <div class="g2">
                    <div class="card">
                        <div class="mut">
                            ${currentRole === "warden" ? "Collected" : "Paid"}
                        </div>
                        <b class="big">₹${paid.toLocaleString("en-IN")}</b>
                    </div>

                    <div class="card">
                        <div class="mut">
                            ${currentRole === "warden" ? "Pending" : "Due"}
                        </div>
                        <b class="big">₹${due.toLocaleString("en-IN")}</b>
                    </div>
                </div>
            `;
        }

        if (fees.length === 0) {
            details.innerHTML = `
                <div class="card">No fee records available.</div>
            `;
            return;
        }

        details.innerHTML = fees.map(fee => {
            const remaining = fee.amount - fee.paidAmount;

            const percentage = fee.amount > 0
                ? (fee.paidAmount / fee.amount) * 100
                : 0;

            return `
                <div class="card">
                    <div class="row">
                        <div>
                            <b>
                                ${currentRole === "warden"
                                    ? safe(fee.name) + ": "
                                    : ""}
                                ${safe(fee.desc)}
                            </b>

                            <p class="mut">Due date: ${safe(fee.due)}</p>
                        </div>

                        ${chip(fee.status)}
                    </div>

                    <div class="g2">
                        <div class="card">
                            <div class="mut">Total Fee</div>
                            <b class="big">
                                ₹${fee.amount.toLocaleString("en-IN")}
                            </b>
                        </div>

                        <div class="card">
                            <div class="mut">Paid Amount</div>
                            <b class="big" style="color:green">
                                ₹${fee.paidAmount.toLocaleString("en-IN")}
                            </b>
                        </div>
                    </div>

                    <div class="card">
                        <div class="mut">Remaining Due</div>
                        <b class="big" style="color:#b91c1c">
                            ₹${remaining.toLocaleString("en-IN")}
                        </b>
                    </div>

                    <div style="background:#e5e7eb;height:10px;border-radius:10px;overflow:hidden;margin:10px 0;">
                        <div style="width:${percentage}%;height:10px;background:#16a34a;"></div>
                    </div>

                    <small>${percentage.toFixed(1)}% paid</small>

                    ${fee.receipt
                        ? `<p class="mut">Receipt: ${safe(fee.receipt)}</p>`
                        : ""}

                    ${remaining > 0 ? `
                        <button class="btn small"
                            onclick="payFee(${Number(fee.id)})">
                            ${currentRole === "warden"
                                ? "Record payment"
                                : "Pay now"}
                        </button>
                    ` : ""}
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Display fees error:", error);

        details.innerHTML = `
            <div class="card">
                Unable to load fees: ${safe(error.message)}
            </div>
        `;
    }
}
