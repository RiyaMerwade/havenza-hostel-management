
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

// GET complaints
// Students see their own complaints; wardens see all.
router.get("/", verifyToken, async (req, res) => {
    try {
        let query = `
            SELECT c.id, c.student_id, c.category, c.description,
                   c.status, c.created_at,
                   u.name, u.email
            FROM complaints c
            JOIN users u ON c.student_id = u.id
        `;

        let params = [];

        if (req.user.role === "student") {
            query += " WHERE c.student_id = ?";
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " ORDER BY c.created_at DESC";

        const [rows] = await db.query(query, params);

        const complaints = rows.map(c => ({
            id: c.id,
            studentId: c.student_id,
            email: c.email,
            name: c.name,
            type: c.category,
            description: c.description,
            status: c.status,
            date: new Date(c.created_at).toLocaleString()
        }));

        res.json({
            success: true,
            complaints
        });

    } catch (error) {
        console.error("Fetch complaints error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch complaints."
        });
    }
});

// STUDENT: Submit complaint
router.post("/", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Only students can submit complaints."
            });
        }

        const { type, description } = req.body;

        if (!type || !description || !description.trim()) {
            return res.status(400).json({
                success: false,
                message: "Complaint type and description are required."
            });
        }

        const [result] = await db.query(
            `INSERT INTO complaints
             (student_id, category, description, status)
             VALUES (?, ?, ?, 'Pending')`,
            [req.user.id, type, description.trim()]
        );

        res.status(201).json({
            success: true,
            message: "Complaint submitted successfully!",
            complaintId: result.insertId
        });

    } catch (error) {
        console.error("Submit complaint error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to submit complaint."
        });
    }
});

// WARDEN: Update complaint status
router.patch("/:id/status", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can update complaint status."
            });
        }

        const complaintId = Number(req.params.id);
        const { status } = req.body;

        const allowedStatuses = ["Pending", "In Progress", "Resolved"];

        if (!Number.isInteger(complaintId) || complaintId <= 0 ||
            !allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid complaint ID or status."
            });
        }

        const [result] = await db.query(
            "UPDATE complaints SET status = ? WHERE id = ?",
            [status, complaintId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Complaint not found."
            });
        }

        res.json({
            success: true,
            message: "Complaint status updated successfully."
        });

    } catch (error) {
        console.error("Update complaint error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to update complaint."
        });
    }
});

module.exports = router;
