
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

// Convert frontend floor names to MySQL integers
const floorToNumber = {
    "Ground Floor": 0,
    "1st Floor": 1,
    "2nd Floor": 2,
    "3rd Floor": 3,
    "4th Floor": 4,
    "5th Floor": 5
};

// Convert MySQL floor integers to frontend names
const numberToFloor = {
    0: "Ground Floor",
    1: "1st Floor",
    2: "2nd Floor",
    3: "3rd Floor",
    4: "4th Floor",
    5: "5th Floor"
};

// GET all rooms with their occupants
router.get("/", verifyToken, async (req, res) => {
    try {
        if (!["student", "warden"].includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        const [rooms] = await db.query(
            `SELECT
                id,
                room_number,
                floor,
                capacity,
                occupied
             FROM hostel_rooms
             ORDER BY floor, room_number`
        );

        const [occupants] = await db.query(
            `SELECT
                rr.room_id,
                u.id AS student_id,
                u.name,
                u.email,
                u.usn
             FROM room_requests rr
             JOIN users u ON rr.student_id = u.id
             WHERE rr.status = 'Approved'
             ORDER BY u.name`
        );

        const roomList = rooms.map(room => {
            const roomOccupants = occupants
                .filter(person => person.room_id === room.id)
                .map(person => ({
                    studentId: person.student_id,
                    name: person.name,
                    email: person.email,
                    usn: person.usn
                }));

            return {
                id: room.id,
                number: room.room_number,
                floor: numberToFloor[room.floor] || "Not specified",
                cap: room.capacity,
                occ: roomOccupants,
                occupied: room.occupied,
                available: Math.max(
                    0,
                    room.capacity - room.occupied
                )
            };
        });

        res.json({
            success: true,
            rooms: roomList
        });

    } catch (error) {
        console.error("Fetch rooms error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch rooms."
        });
    }
});

// WARDEN: Add a new room
router.post("/", verifyToken, async (req, res) => {
    try {
        if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Only wardens can add rooms."
            });
        }

        const { number, floor, cap } = req.body;

        const roomNumber = String(number || "").trim();
        const capacity = Number(cap);
        const floorNumber = floorToNumber[floor];

        if (
            !roomNumber ||
            roomNumber.length > 20 ||
            floorNumber === undefined ||
            !Number.isInteger(capacity) ||
            capacity < 1 ||
            capacity > 6
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid room number, floor and capacity between 1 and 6."
            });
        }

        const [existing] = await db.query(
            "SELECT id FROM hostel_rooms WHERE room_number = ?",
            [roomNumber]
        );

        if (existing.length) {
            return res.status(409).json({
                success: false,
                message: "This room already exists."
            });
        }

        await db.query(
            `INSERT INTO hostel_rooms
             (room_number, floor, capacity, occupied)
             VALUES (?, ?, ?, 0)`,
            [roomNumber, floorNumber, capacity]
        );

        res.status(201).json({
            success: true,
            message: "Room added successfully."
        });

    } catch (error) {
        console.error("Add room error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "This room already exists."
            });
        }

        res.status(500).json({
            success: false,
            message: "Unable to add room."
        });
    }
});

// GET room requests
// Warden sees all requests; student sees their own.
router.get("/requests", verifyToken, async (req, res) => {
    try {
        let query = `
            SELECT
                rr.id,
                rr.student_id,
                rr.room_id,
                rr.status,
                DATE_FORMAT(
                    rr.request_date, '%Y-%m-%d %H:%i:%s'
                ) AS request_date,
                u.name AS student_name,
                u.email AS student_email,
                u.usn,
                h.room_number,
                h.floor
            FROM room_requests rr
            JOIN users u ON rr.student_id = u.id
            JOIN hostel_rooms h ON rr.room_id = h.id
        `;

        const params = [];

        if (req.user.role === "student") {
            query += " WHERE rr.student_id = ?";
            params.push(req.user.id);
        } else if (req.user.role !== "warden") {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        query += " ORDER BY rr.request_date DESC";

        const [rows] = await db.query(query, params);

        res.json({
            success: true,
            requests: rows.map(r => ({
                id: r.id,
                studentId: r.student_id,
                studentName: r.student_name,
                studentEmail: r.student_email,
                usn: r.usn,
                roomId: r.room_id,
                roomNumber: r.room_number,
                floor: numberToFloor[r.floor] || "Not specified",
                status: r.status,
                date: r.request_date
            }))
        });

    } catch (error) {
        console.error("Fetch room requests error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch room requests."
        });
    }
});

// STUDENT: Request a room
router.post("/requests", verifyToken, async (req, res) => {
    if (req.user.role !== "student") {
        return res.status(403).json({
            success: false,
            message: "Only students can request rooms."
        });
    }

    let connection;

    try {
        const roomId = Number(req.body.roomId);

        if (!Number.isInteger(roomId) || roomId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Select a valid room."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lock student row to prevent simultaneous allocations
        const [students] = await connection.query(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [req.user.id]
        );

        if (!students.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        // Check whether student already has a room
        const [allocated] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ? AND status = 'Approved'
             LIMIT 1`,
            [req.user.id]
        );

        if (allocated.length) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "You already have a room allotted."
            });
        }

        // Check for existing pending request
        const [pending] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ? AND status = 'Pending'
             LIMIT 1`,
            [req.user.id]
        );

        if (pending.length) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "You already have a pending room request."
            });
        }

        // Lock selected room
        const [rooms] = await connection.query(
            "SELECT * FROM hostel_rooms WHERE id = ? FOR UPDATE",
            [roomId]
        );

        if (!rooms.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Room not found."
            });
        }

        const room = rooms[0];

        if (room.occupied >= room.capacity) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This room is no longer available."
            });
        }

        await connection.query(
            `INSERT INTO room_requests
             (student_id, room_id, status)
             VALUES (?, ?, 'Pending')`,
            [req.user.id, roomId]
        );

        await connection.commit();

        res.status(201).json({
            success: true,
            message: "Room request sent to the warden."
        });

    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Room request error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to submit room request."
        });

    } finally {
        if (connection) connection.release();
    }
});

// WARDEN: Approve or reject a room request
router.patch("/requests/:id/status", verifyToken, async (req, res) => {
    if (req.user.role !== "warden") {
        return res.status(403).json({
            success: false,
            message: "Only wardens can manage room requests."
        });
    }

    let connection;

    try {
        const requestId = Number(req.params.id);
        const { status } = req.body;

        if (
            !Number.isInteger(requestId) ||
            requestId <= 0 ||
            !["Approved", "Rejected"].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid request ID or status."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [requestRows] = await connection.query(
            "SELECT * FROM room_requests WHERE id = ? FOR UPDATE",
            [requestId]
        );

        if (!requestRows.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Room request not found."
            });
        }

        const request = requestRows[0];

        if (request.status !== "Pending") {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This request is no longer pending."
            });
        }

        if (status === "Rejected") {
            await connection.query(
                "UPDATE room_requests SET status = 'Rejected' WHERE id = ?",
                [requestId]
            );

            await connection.commit();

            return res.json({
                success: true,
                message: "Room request rejected."
            });
        }

        // Lock student and room during approval
        const [students] = await connection.query(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [request.student_id]
        );

        const [rooms] = await connection.query(
            "SELECT * FROM hostel_rooms WHERE id = ? FOR UPDATE",
            [request.room_id]
        );

        if (!students.length || !rooms.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Student or requested room not found."
            });
        }

        const room = rooms[0];

        const [existingAllocation] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ? AND status = 'Approved'
             LIMIT 1`,
            [request.student_id]
        );

        if (existingAllocation.length) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This student already has a room allotted."
            });
        }

        if (room.occupied >= room.capacity) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This room is full. Request cannot be approved."
            });
        }

        await connection.query(
            `UPDATE room_requests
             SET status = 'Approved'
             WHERE id = ?`,
            [requestId]
        );

        await connection.query(
            `UPDATE hostel_rooms
             SET occupied = occupied + 1
             WHERE id = ?`,
            [request.room_id]
        );

        await connection.commit();

        res.json({
            success: true,
            message: "Room request approved and bed allotted."
        });

    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Update room request error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update room request."
        });

    } finally {
        if (connection) connection.release();
    }
});

// WARDEN: Manually allot a bed
router.post("/:id/allot", verifyToken, async (req, res) => {
    if (req.user.role !== "warden") {
        return res.status(403).json({
            success: false,
            message: "Only wardens can allot beds."
        });
    }

    let connection;

    try {
        const roomId = Number(req.params.id);
        const studentId = Number(req.body.studentId);

        if (
            !Number.isInteger(roomId) || roomId <= 0 ||
            !Number.isInteger(studentId) || studentId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Select a valid room and student."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [students] = await connection.query(
            "SELECT id FROM users WHERE id = ? AND role = 'student' FOR UPDATE",
            [studentId]
        );

        const [rooms] = await connection.query(
            "SELECT * FROM hostel_rooms WHERE id = ? FOR UPDATE",
            [roomId]
        );

        if (!students.length || !rooms.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Student or room not found."
            });
        }

        const room = rooms[0];

        const [allocated] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ? AND status = 'Approved'
             LIMIT 1`,
            [studentId]
        );

        if (allocated.length) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This student already has a room."
            });
        }

        if (room.occupied >= room.capacity) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "Room is full."
            });
        }

        // If student has a pending request, approve it
        const [pending] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ? AND status = 'Pending'
             LIMIT 1 FOR UPDATE`,
            [studentId]
        );

        if (pending.length) {
            await connection.query(
                `UPDATE room_requests
                 SET room_id = ?, status = 'Approved'
                 WHERE id = ?`,
                [roomId, pending[0].id]
            );
        } else {
            await connection.query(
                `INSERT INTO room_requests
                 (student_id, room_id, status)
                 VALUES (?, ?, 'Approved')`,
                [studentId, roomId]
            );
        }

        await connection.query(
            `UPDATE hostel_rooms
             SET occupied = occupied + 1
             WHERE id = ?`,
            [roomId]
        );

        await connection.commit();

        res.json({
            success: true,
            message: "Bed allotted successfully."
        });

    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Manual room allotment error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to allot bed."
        });

    } finally {
        if (connection) connection.release();
    }
});

// WARDEN: Vacate a student's bed
router.delete("/:id/occupants/:studentId", verifyToken, async (req, res) => {
    if (req.user.role !== "warden") {
        return res.status(403).json({
            success: false,
            message: "Only wardens can vacate beds."
        });
    }

    let connection;

    try {
        const roomId = Number(req.params.id);
        const studentId = Number(req.params.studentId);

        if (
            !Number.isInteger(roomId) || roomId <= 0 ||
            !Number.isInteger(studentId) || studentId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid room or student."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [students] = await connection.query(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [studentId]
        );

        const [rooms] = await connection.query(
            "SELECT * FROM hostel_rooms WHERE id = ? FOR UPDATE",
            [roomId]
        );

        if (!students.length || !rooms.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Student or room not found."
            });
        }

        const [allocation] = await connection.query(
            `SELECT id FROM room_requests
             WHERE student_id = ?
             AND room_id = ?
             AND status = 'Approved'
             LIMIT 1 FOR UPDATE`,
            [studentId, roomId]
        );

        if (!allocation.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Student is not allotted to this room."
            });
        }

        await connection.query(
            "DELETE FROM room_requests WHERE id = ?",
            [allocation[0].id]
        );

        await connection.query(
            `UPDATE hostel_rooms
             SET occupied = GREATEST(occupied - 1, 0)
             WHERE id = ?`,
            [roomId]
        );

        await connection.commit();

        res.json({
            success: true,
            message: "Bed vacated successfully."
        });

    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Vacate room error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to vacate bed."
        });

    } finally {
        if (connection) connection.release();
    }
});

module.exports = router;
