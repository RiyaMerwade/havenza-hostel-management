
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

// WARDEN: Get all registered students
router.get("/students", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const [students] = await db.query(
            `SELECT id, name, email
             FROM users
             WHERE role = 'student'
             ORDER BY name`
        );

        res.json({
            success: true,
            students
        });

    } catch (error) {
        console.error("Fetch students error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch students."
        });
    }
});

// GET attendance records
// Warden sees all records; student sees only their own.
router.get("/", verifyToken, async (req, res) => {
    try {
        let query = `
            SELECT a.id, a.student_id,
                   DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
                   a.status, u.name, u.email
            FROM attendance a
            JOIN users u ON a.student_id = u.id
        `;

        const params = [];

        if (req.user.role === "student") {
            query += " WHERE a.student_id = ?";
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " ORDER BY a.attendance_date DESC";

        const [records] = await db.query(query, params);

        res.json({
            success: true,
            attendance: records.map(record => ({
                id: record.id,
                studentId: record.student_id,
                name: record.name,
                email: record.email,
                date: record.attendance_date,
                status: record.status
            }))
        });

    } catch (error) {
        console.error("Fetch attendance error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch attendance."
        });
    }
});

// WARDEN: Mark or update today's attendance
router.post("/:studentId", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can mark attendance."
            });
        }

        const studentId = Number(req.params.studentId);
        const { status } = req.body;

        if (!Number.isInteger(studentId) || studentId <= 0 ||
            !["Present", "Absent"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid student ID or attendance status."
            });
        }

        const [students] = await db.query(
            "SELECT id FROM users WHERE id = ? AND role = 'student'",
            [studentId]
        );

        if (students.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        await db.query(
            `INSERT INTO attendance (student_id, attendance_date, status)
             VALUES (?, CURDATE(), ?)
             ON DUPLICATE KEY UPDATE status = VALUES(status)`,
            [studentId, status]
        );

        res.json({
            success: true,
            message: `Attendance marked ${status}.`
        });

    } catch (error) {
        console.error("Mark attendance error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to mark attendance."
        });
    }
});

module.exports = router;
