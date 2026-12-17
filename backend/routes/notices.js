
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

// GET all notices
// Students and wardens can view notices
router.get("/", verifyToken, async (req, res) => {
    try {
        if (!["student", "warden"].includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const [rows] = await db.query(
            `SELECT
                n.id,
                n.warden_id,
                n.title,
                n.message,
                n.is_pinned,
                DATE_FORMAT(
                    n.created_at, '%Y-%m-%d %H:%i:%s'
                ) AS created_at,
                u.name AS warden_name
             FROM notices n
             JOIN users u ON n.warden_id = u.id
             ORDER BY n.is_pinned DESC, n.created_at DESC`
        );

        res.json({
            success: true,
            notices: rows.map(n => ({
                id: n.id,
                title: n.title,
                description: n.message,
                pin: Boolean(n.is_pinned),
                date: n.created_at,
                wardenName: n.warden_name
            }))
        });

    } catch (error) {
        console.error("Fetch notices error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch notices."
        });
    }
});

// WARDEN: Publish a notice
router.post("/", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can publish notices."
            });
        }

        const { title, description, pin } = req.body;

        if (
            typeof title !== "string" ||
            typeof description !== "string" ||
            !title.trim() ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a title and a message."
            });
        }

        if (title.trim().length > 150) {
            return res.status(400).json({
                success: false,
                message: "Notice title cannot exceed 150 characters."
            });
        }

        await db.query(
            `INSERT INTO notices
             (warden_id, title, message, is_pinned)
             VALUES (?, ?, ?, ?)`,
            [
                req.user.id,
                title.trim(),
                description.trim(),
                pin ? 1 : 0
            ]
        );

        res.status(201).json({
            success: true,
            message: "Notice published successfully."
        });

    } catch (error) {
        console.error("Publish notice error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to publish notice."
        });
    }
});

// WARDEN: Delete a notice
router.delete("/:id", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can delete notices."
            });
        }

        const noticeId = Number(req.params.id);

        if (!Number.isInteger(noticeId) || noticeId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid notice ID."
            });
        }

        const [result] = await db.query(
            "DELETE FROM notices WHERE id = ?",
            [noticeId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Notice not found."
            });
        }

        res.json({
            success: true,
            message: "Notice deleted successfully."
        });

    } catch (error) {
        console.error("Delete notice error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to delete notice."
        });
    }
});

module.exports = router;
