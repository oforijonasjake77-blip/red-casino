
import express from "express";
import dotenv from "dotenv";
import pool from "./db.js";

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.static("public"));

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      service: "Redline Casino API",
      database: "connected"
    });
  } catch (error) {
    console.error("Database connection failed:", error.message);
    res.status(503).json({
      ok: false,
      database: "disconnected"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
