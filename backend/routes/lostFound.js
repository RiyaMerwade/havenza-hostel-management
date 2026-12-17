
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

// GET all lost and found reports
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
                lf.id,
                lf.user_id,
                lf.item_name,
                lf.description,
                lf.item_type,
                lf.status,
                DATE_FORMAT(
                    lf.reported_at, '%Y-%m-%d %H:%i:%s'
                ) AS reported_at,
                u.name,
                u.email
             FROM lost_found lf
             JOIN users u ON lf.user_id = u.id
             ORDER BY lf.reported_at DESC`
        );

        res.json({
            success: true,
            reports: rows.map(r => ({
                id: r.id,
                userId: r.user_id,
                name: r.name,
                email: r.email,
                item: r.item_name,
                description: r.description,
                type: r.item_type,
                status: r.status === "Active" ? "Open" : "Claimed",
                date: r.reported_at
            }))
        });

    } catch (error) {
        console.error("Fetch lost and found error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch lost and found reports."
        });
    }
});

// POST a lost or found report
router.post("/", verifyToken, async (req, res) => {
    try {
        if (!["student", "warden"].includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const { type, item, description } = req.body;

        if (
            !["Lost", "Found"].includes(type) ||
            typeof item !== "string" ||
            typeof description !== "string" ||
            !item.trim() ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid item type, item name and description."
            });
        }

        if (item.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "Item name cannot exceed 100 characters."
            });
        }

        await db.query(
            `INSERT INTO lost_found
             (user_id, item_name, description, item_type, status)
             VALUES (?, ?, ?, ?, 'Active')`,
            [
                req.user.id,
                item.trim(),
                description.trim(),
                type
            ]
        );

        res.status(201).json({
            success: true,
            message: "Report submitted successfully."
        });

    } catch (error) {
        console.error("Submit lost and found report error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to submit report."
        });
    }
});

// Mark an item as claimed
// Only the report owner or a warden can do this
router.patch("/:id/claim", verifyToken, async (req, res) => {
    try {
        const reportId = Number(req.params.id);

        if (!Number.isInteger(reportId) || reportId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid report ID."
            });
        }

        let query = `
            UPDATE lost_found
            SET status = 'Claimed'
            WHERE id = ? AND status = 'Active'
        `;

        const params = [reportId];

        if (req.user.role === "student") {
            query += " AND user_id = ?";
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const [result] = await db.query(query, params);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Report not found, already claimed, or you are not its owner."
            });
        }

        res.json({
            success: true,
            message: "Item marked as claimed."
        });

    } catch (error) {
        console.error("Claim item error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update item status."
        });
    }
});

module.exports = router;
