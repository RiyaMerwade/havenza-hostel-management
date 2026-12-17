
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

// Validate YYYY-MM-DD date format
function isValidDate(date) {
    return typeof date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        !Number.isNaN(Date.parse(date));
}

// GET today's menu or menu for a selected date
router.get("/menu", verifyToken, async (req, res) => {
    try {
        const menuDate = req.query.date;

        if (menuDate && !isValidDate(menuDate)) {
            return res.status(400).json({
                success: false,
                message: "Invalid menu date."
            });
        }

        let query = `
            SELECT
                id,
                DATE_FORMAT(menu_date, '%Y-%m-%d') AS menu_date,
                breakfast,
                lunch,
                dinner
            FROM mess_menu
        `;

        const params = [];

        if (menuDate) {
            query += " WHERE menu_date = ?";
            params.push(menuDate);
        } else {
            query += " WHERE menu_date = CURDATE()";
        }

        query += " LIMIT 1";

        const [rows] = await db.query(query, params);

        res.json({
            success: true,
            menu: rows.length ? {
                id: rows[0].id,
                date: rows[0].menu_date,
                breakfast: rows[0].breakfast || "",
                lunch: rows[0].lunch || "",
                dinner: rows[0].dinner || ""
            } : null
        });

    } catch (error) {
        console.error("Fetch mess menu error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch mess menu."
        });
    }
});

// WARDEN: Add or update the menu for a date
router.post("/menu", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can update the mess menu."
            });
        }

        const { date, breakfast, lunch, dinner } = req.body;

        if (
            !isValidDate(date) ||
            !breakfast || !breakfast.trim() ||
            !lunch || !lunch.trim() ||
            !dinner || !dinner.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid date and all three meals."
            });
        }

        await db.query(
            `INSERT INTO mess_menu
             (menu_date, breakfast, lunch, dinner)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                breakfast = VALUES(breakfast),
                lunch = VALUES(lunch),
                dinner = VALUES(dinner)`,
            [
                date,
                breakfast.trim(),
                lunch.trim(),
                dinner.trim()
            ]
        );

        res.json({
            success: true,
            message: "Mess menu saved successfully."
        });

    } catch (error) {
        console.error("Save mess menu error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to save mess menu."
        });
    }
});

// GET feedback for a date
// Students see their own feedback; wardens see all feedback.
router.get("/feedback", verifyToken, async (req, res) => {
    try {
        const feedbackDate = req.query.date;

        if (feedbackDate && !isValidDate(feedbackDate)) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback date."
            });
        }

        let query = `
            SELECT
                mf.id,
                mf.student_id,
                DATE_FORMAT(mf.menu_date, '%Y-%m-%d') AS date,
                mf.rating,
                mf.feedback AS comment,
                u.name,
                u.email
            FROM mess_feedback mf
            JOIN users u ON mf.student_id = u.id
        `;

        const conditions = [];
        const params = [];

        if (feedbackDate) {
            conditions.push("mf.menu_date = ?");
            params.push(feedbackDate);
        } else {
            conditions.push("mf.menu_date = CURDATE()");
        }

        if (req.user.role === "student") {
            conditions.push("mf.student_id = ?");
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " WHERE " + conditions.join(" AND ");
        query += " ORDER BY mf.submitted_at DESC";

        const [rows] = await db.query(query, params);

        res.json({
            success: true,
            feedback: rows
        });

    } catch (error) {
        console.error("Fetch mess feedback error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch mess feedback."
        });
    }
});

// STUDENT: Submit feedback once per day
router.post("/feedback", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Only students can submit mess feedback."
            });
        }

        const { date, rating, comment } = req.body;
        const ratingValue = Number(rating);

        if (
            !isValidDate(date) ||
            !Number.isInteger(ratingValue) ||
            ratingValue < 1 ||
            ratingValue > 5
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid date and rating between 1 and 5."
            });
        }

        const [existing] = await db.query(
            `SELECT id
             FROM mess_feedback
             WHERE student_id = ? AND menu_date = ?
             LIMIT 1`,
            [req.user.id, date]
        );

        if (existing.length) {
            return res.status(409).json({
                success: false,
                message: "You have already submitted feedback for this date."
            });
        }

        await db.query(
            `INSERT INTO mess_feedback
             (student_id, menu_date, rating, feedback)
             VALUES (?, ?, ?, ?)`,
            [
                req.user.id,
                date,
                ratingValue,
                comment ? String(comment).trim() : null
            ]
        );

        res.status(201).json({
            success: true,
            message: "Mess feedback submitted successfully."
        });

    } catch (error) {
        console.error("Submit mess feedback error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to submit mess feedback."
        });
    }
});

module.exports = router;
