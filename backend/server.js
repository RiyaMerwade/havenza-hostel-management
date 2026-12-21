
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./db");

// Import routes
const authRoutes = require("./routes/auth");
const complaintsRoutes = require("./routes/complaints");
const attendanceRoutes = require("./routes/attendance");
const leaveRoutes = require("./routes/leave");
const feesRoutes = require("./routes/fees");
const messRoutes = require("./routes/mess");
const roomsRoutes = require("./routes/rooms");
const noticesRoutes = require("./routes/notices");
const lostFoundRoutes = require("./routes/lostFound");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Home route
app.get("/", (req, res) => {
    res.send("Havenza Backend is Running!");
});

// Database test route
app.get("/test-db", async (req, res) => {
    try {
        const [result] = await db.query(
            "SELECT DATABASE() AS database_name"
        );

        res.json({
            success: true,
            message: "MySQL Connected Successfully!",
            database: result[0].database_name
        });

    } catch (error) {
        console.error("Database error:", error);

        res.status(500).json({
            success: false,
            message: "Database connection failed."
        });
    }
});

// Authentication API
app.use("/api/auth", authRoutes);

// Complaints API
app.use("/api/complaints", complaintsRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/fees", feesRoutes);
app.use("/api/mess", messRoutes);
app.use("/api/rooms", roomsRoutes);
app.use("/api/notices", noticesRoutes);
app.use("/api/lost-found", lostFoundRoutes);

// Export Express app for Vercel
module.exports = app;

// Start local server only during local development
if (require.main === module) {
    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
        console.log(`Havenza Backend running at http://localhost:${PORT}`);
    });
}