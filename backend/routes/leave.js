
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../db");

const router = express.Router();

// Verify login token
function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Please login first."
        });
    }

    try {
        const token = authHeader.split(" ")[1];
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session."
        });
    }
}

// GET leave applications
// Students see their own; wardens see all.
router.get("/", verifyToken, async (req, res) => {
    try {
        let query = `
            SELECT l.id, l.student_id, l.from_date, l.to_date,
                   l.reason, l.status, l.applied_at,
                   u.name, u.email
            FROM leave_applications l
            JOIN users u ON l.student_id = u.id
        `;

        const params = [];

        if (req.user.role === "student") {
            query += " WHERE l.student_id = ?";
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " ORDER BY l.applied_at DESC";

        const [rows] = await db.query(query, params);

        res.json({
            success: true,
            leaves: rows.map(l => ({
                id: l.id,
                studentId: l.student_id,
                name: l.name,
                email: l.email,
                from: l.from_date,
                to: l.to_date,
                reason: l.reason,
                status: l.status
            }))
        });

    } catch (error) {
        console.error("Fetch leave applications error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch leave applications."
        });
    }
});

// STUDENT: Apply for leave
router.post("/", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Only students can apply for leave."
            });
        }

        const { from, to, reason } = req.body;

        if (!from || !to || !reason || !reason.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide both dates and a reason."
            });
        }

        if (to < from) {
            return res.status(400).json({
                success: false,
                message: "The end date cannot be before the start date."
            });
        }

        await db.query(
            `INSERT INTO leave_applications
             (student_id, from_date, to_date, reason, status)
             VALUES (?, ?, ?, ?, 'Pending')`,
            [req.user.id, from, to, reason.trim()]
        );

        res.status(201).json({
            success: true,
            message: "Leave application submitted successfully."
        });

    } catch (error) {
        console.error("Apply leave error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to submit leave application."
        });
    }
});

// WARDEN: Approve or reject leave
router.patch("/:id/status", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can decide leave applications."
            });
        }

        const leaveId = Number(req.params.id);
        const { status } = req.body;

        if (!Number.isInteger(leaveId) || leaveId <= 0 ||
            !["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave ID or status."
            });
        }

        const [result] = await db.query(
            `UPDATE leave_applications
             SET status = ?
             WHERE id = ? AND status = 'Pending'`,
            [status, leaveId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Pending leave application not found."
            });
        }

        res.json({
            success: true,
            message: `Leave application ${status.toLowerCase()} successfully.`
        });

    } catch (error) {
        console.error("Decide leave error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to update leave application."
        });
    }
});

module.exports = router;
