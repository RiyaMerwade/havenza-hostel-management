
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../db");

const router = express.Router();

// Verify JWT token
function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Please login first."
        });
    }

    try {
        req.user = jwt.verify(
            authHeader.split(" ")[1],
            process.env.JWT_SECRET
        );
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session."
        });
    }
}

// WARDEN: Get registered students for the fee form
router.get("/students", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const [students] = await db.query(
            "SELECT id, name, email FROM users WHERE role = 'student' ORDER BY name"
        );

        res.json({
            success: true,
            students
        });

    } catch (error) {
        console.error("Fetch fee students error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch students."
        });
    }
});

// GET fee records: students see their own; wardens see all
router.get("/", verifyToken, async (req, res) => {
    try {
        let query = `
            SELECT
                f.id,
                f.student_id,
                f.description,
                f.amount,
                f.paid_amount,
                DATE_FORMAT(f.due_date, '%Y-%m-%d') AS due_date,
                f.status,
                f.receipt,
                u.name,
                u.email
            FROM hostel_fees f
            JOIN users u ON f.student_id = u.id
        `;

        const params = [];

        if (req.user.role === "student") {
            query += " WHERE f.student_id = ?";
            params.push(req.user.id);

        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " ORDER BY f.created_at DESC";

        const [rows] = await db.query(query, params);

        res.json({
            success: true,

            fees: rows.map(f => ({
                id: f.id,
                studentId: f.student_id,
                name: f.name,
                email: f.email,
                desc: f.description,
                amount: Number(f.amount),
                paidAmount: Number(f.paid_amount),

                // Date is already formatted by MySQL.
                // No JavaScript timezone conversion is needed.
                due: f.due_date || "",

                status: f.status,
                receipt: f.receipt || ""
            }))
        });

    } catch (error) {
        console.error("Fetch fees error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch fee records."
        });
    }
});

// WARDEN: Add a fee or update the matching student's fee description
router.post("/", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can add or update fees."
            });
        }

        const { studentId, desc, amount, due } = req.body;
        const feeAmount = Number(amount);

        if (
            !Number.isInteger(Number(studentId)) ||
            Number(studentId) <= 0 ||
            !desc ||
            !desc.trim() ||
            !Number.isFinite(feeAmount) ||
            feeAmount <= 0 ||
            !due
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a student, description, valid amount and due date."
            });
        }

        const [students] = await db.query(
            "SELECT id FROM users WHERE id = ? AND role = 'student'",
            [Number(studentId)]
        );

        if (!students.length) {
            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        const [existing] = await db.query(
            `SELECT id, paid_amount
             FROM hostel_fees
             WHERE student_id = ?
             AND LOWER(description) = LOWER(?)
             LIMIT 1`,
            [Number(studentId), desc.trim()]
        );

        if (existing.length) {
            const fee = existing[0];
            const paidAmount = Number(fee.paid_amount);

            if (feeAmount < paidAmount) {
                return res.status(400).json({
                    success: false,
                    message: "Total fee cannot be less than the amount already paid."
                });
            }

            const status = paidAmount >= feeAmount
                ? "Paid"
                : paidAmount > 0
                    ? "Partially Paid"
                    : "Pending";

            await db.query(
                `UPDATE hostel_fees
                 SET amount = ?, due_date = ?, status = ?
                 WHERE id = ?`,
                [feeAmount, due, status, fee.id]
            );

            return res.json({
                success: true,
                message: "Fee updated successfully."
            });
        }

        await db.query(
            `INSERT INTO hostel_fees
             (student_id, description, amount, paid_amount, due_date, status)
             VALUES (?, ?, ?, 0, ?, 'Pending')`,
            [Number(studentId), desc.trim(), feeAmount, due]
        );

        res.status(201).json({
            success: true,
            message: "Fee added successfully."
        });

    } catch (error) {
        console.error("Add fee error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to add or update fee."
        });
    }
});

// Record a partial or full payment.
// This records a payment in the project database;
// it does not process real money.
router.post("/:id/payments", verifyToken, async (req, res) => {
    let connection;

    try {
        const feeId = Number(req.params.id);
        const payment = Number(req.body.amount);

        if (
            !Number.isInteger(feeId) ||
            feeId <= 0 ||
            !Number.isFinite(payment) ||
            payment <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid fee ID and payment amount."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        let query = "SELECT * FROM hostel_fees WHERE id = ?";
        const params = [feeId];

        if (req.user.role === "student") {
            query += " AND student_id = ?";
            params.push(req.user.id);

        } else if (req.user.role !== "warden") {
            await connection.rollback();

            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " FOR UPDATE";

        const [fees] = await connection.query(query, params);

        if (!fees.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Fee record not found."
            });
        }

        const fee = fees[0];

        const remaining =
            Number(fee.amount) - Number(fee.paid_amount);

        if (payment > remaining) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: `Payment cannot exceed remaining due of ₹${remaining}.`
            });
        }

        const newPaidAmount =
            Number(fee.paid_amount) + payment;

        const newStatus =
            newPaidAmount >= Number(fee.amount)
                ? "Paid"
                : "Partially Paid";

        const receipt = "RCP-" + Date.now();

        await connection.query(
            `UPDATE hostel_fees
             SET paid_amount = ?, status = ?, receipt = ?
             WHERE id = ?`,
            [newPaidAmount, newStatus, receipt, feeId]
        );

        await connection.commit();

        res.json({
            success: true,
            message: "Payment recorded successfully.",
            paidAmount: newPaidAmount,
            remaining: Number(fee.amount) - newPaidAmount,
            status: newStatus,
            receipt
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Record payment error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to record payment."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

module.exports = router;
