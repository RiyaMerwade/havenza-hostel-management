
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");

const router = express.Router();

const STUDENT_EMAIL_REGEX = /^[^\s@]+@kletech\.ac\.in$/i;
const WARDEN_EMAIL_REGEX = /^[^\s@]+@warden\.hostel\.com$/i;

function resolveEmailRole(email) {
    if (WARDEN_EMAIL_REGEX.test(email)) {
        return "warden";
    }

    if (STUDENT_EMAIL_REGEX.test(email)) {
        return "student";
    }

    return null;
}

// REGISTER
router.post("/register", async (req, res) => {
    try {
        const {
            name, email, phone, password,
            usn, branch, year, username
        } = req.body;

        if (!name || !email || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: "Please fill all required fields."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const role = resolveEmailRole(normalizedEmail);

        if (!role) {
            return res.status(400).json({
                success: false,
                message: "Registration is restricted to @kletech.ac.in student emails or @warden.hostel.com warden emails."
            });
        }

        let studentUSN = null;
        let studentBranch = null;
        let studentYear = null;
        let wardenUsername = null;

        if (role === "student") {
            if (!usn || !branch || !year) {
                return res.status(400).json({
                    success: false,
                    message: "USN, branch and year are required."
                });
            }

            studentUSN = usn.trim().toUpperCase();
            studentBranch = branch;
            studentYear = parseInt(year, 10);

            if (Number.isNaN(studentYear)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid year."
                });
            }
        } else {
            if (!username) {
                return res.status(400).json({
                    success: false,
                    message: "Warden username is required."
                });
            }

            wardenUsername = username.trim();
        }

        const [existing] = await db.query(
            `SELECT id FROM users
             WHERE email = ?
             OR (? IS NOT NULL AND usn = ?)
             OR (? IS NOT NULL AND username = ?)`,
            [
                normalizedEmail,
                studentUSN, studentUSN,
                wardenUsername, wardenUsername
            ]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email, USN or username already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await db.query(
            `INSERT INTO users
            (name, email, phone, usn, branch, year,
             username, password_hash, role)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                normalizedEmail,
                phone.trim(),
                studentUSN,
                studentBranch,
                studentYear,
                wardenUsername,
                passwordHash,
                role
            ]
        );

        res.status(201).json({
            success: true,
            message: `Registered as ${role}. Please login.`,
            userId: result.insertId
        });

    } catch (error) {
        console.error("Registration error:", error);
        res.status(500).json({
            success: false,
            message: "Registration failed. Check backend terminal."
        });
    }
});

// LOGIN
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();

        const [users] = await db.query(
            "SELECT * FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            if (!resolveEmailRole(normalizedEmail)) {
                return res.status(400).json({
                    success: false,
                    message: "Only @kletech.ac.in student emails or @warden.hostel.com warden emails are allowed."
                });
            }

            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        if (user.role === "student" && !STUDENT_EMAIL_REGEX.test(normalizedEmail)) {
            return res.status(403).json({
                success: false,
                message: "Students must login with an @kletech.ac.in email address."
            });
        }

        const validPassword = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { id: user.id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        res.json({
            success: true,
            message: "Login successful.",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                usn: user.usn,
                branch: user.branch,
                year: user.year,
                username: user.username
            }
        });

    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({
            success: false,
            message: "Login failed. Check backend terminal."
        });
    }
});

module.exports = router;
