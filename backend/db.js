const mysql = require("mysql2/promise");
require("dotenv").config();

const db = mysql.createPool({
    host: process.env.MYSQLHOST,
    port: Number(process.env.MYSQLPORT || 4000),
    user: process.env.MYSQLUSER,
    password: process.env.MYSQLPASSWORD,
    database: process.env.MYSQLDATABASE,

    // Required TLS connection for TiDB Cloud Starter
    ssl: process.env.MYSQL_SSL === "true"
        ? { minVersion: "TLSv1.2" }
        : undefined,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

async function testConnection() {
    let connection;

    try {
        connection = await db.getConnection();

        const [result] = await connection.query(
            "SELECT DATABASE() AS database_name"
        );

        console.log("MySQL Database Connected Successfully!");
        console.log("Connected Database:", result[0].database_name);

    } catch (error) {
        console.error("MySQL Connection Failed:", error.message);
    } finally {
        if (connection) connection.release();
    }
}

testConnection();

module.exports = db;