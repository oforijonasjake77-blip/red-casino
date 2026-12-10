
import "dotenv/config";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "./db.js";

const app = express();

app.use(express.json({ limit: "20kb" }));
app.use(express.static("public"));

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 64) {
  throw new Error("JWT_SECRET is missing or too short");
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({ error: "Login required" });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

app.post("/api/register", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim().toLowerCase();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = req.body.password;

    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return res.status(400).json({ error: "Username must be 3-30 characters using letters, numbers or underscores" });
    }

    if (typeof email !== "string" || email.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address" });
    }

    if (typeof password !== "string" || password.length < 12 ||
        password.length > 72) {
      return res.status(400).json({ error: "Password must be 12-72 characters" });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, balance, created_at`,
      [username, email, passwordHash]
    );

    const user = result.rows[0];

    const token = jwt.sign(
      { userId: user.id.toString() },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.status(201).json({ message: "Account created", user, token });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Username or email already exists" });
    }

    console.error("Registration error:", error.message);
    res.status(500).json({ error: "Could not create account" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = req.body.password;

    if (typeof password !== "string" || !email) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const result = await pool.query(
      `SELECT id, username, email, password_hash, balance, created_at
       FROM users WHERE email = $1`,
      [email]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }

    const token = jwt.sign(
      { userId: user.id.toString() },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    delete user.password_hash;

    res.json({ message: "Login successful", user, token });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ error: "Could not log in" });
  }
});

app.get("/api/me", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, username, email, balance, created_at
       FROM users WHERE id = $1`,
      [req.user.userId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Account not found" });
    }

    res.json({ user: result.rows[0] });
  } catch (error) {
    console.error("Account lookup error:", error.message);
    res.status(500).json({ error: "Could not retrieve account" });
  }
});

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      service: "Redline Casino API",
      database: "connected"
    });
  } catch {
    res.status(503).json({ ok: false, database: "disconnected" });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
