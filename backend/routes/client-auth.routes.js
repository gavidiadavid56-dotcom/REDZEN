import { Router } from "express";
import crypto from "crypto";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";

const router = Router();
const AUTH_SECRET = process.env.AUTH_SECRET || "dev_secret";

const hashPassword = (password) =>
  crypto.createHash("sha256").update(password).digest("hex");

const parseCookies = (cookieHeader = "") =>
  cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, item) => {
      const [key, ...rest] = item.split("=");
      acc[key] = decodeURIComponent(rest.join("="));
      return acc;
    }, {});

const signToken = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(body)
    .digest("base64url");
  return `${body}.${signature}`;
};

const verifyToken = (token) => {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(body)
    .digest("base64url");
  if (expected !== signature) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

const setAuthCookie = (res, token) => {
  const cookie = [
    `client_auth=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax"
  ];
  res.setHeader("Set-Cookie", cookie.join("; "));
};

const clearUserAuthCookie = (res) => {
  res.setHeader(
    "Set-Cookie",
    "auth=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax"
  );
};

const clearAuthCookie = (res) => {
  res.setHeader(
    "Set-Cookie",
    "client_auth=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax"
  );
};

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "Email y contraseña son obligatorios." });
    }
    const passwordHash = hashPassword(String(password));
    const [rows] = await db.query(
      `SELECT id, full_name, email, status
      FROM clients
      WHERE email = ? AND password_hash = ?
      LIMIT 1`,
      [email, passwordHash]
    );
    if (!rows.length) {
      return res.status(401).json({ message: "Credenciales inválidas." });
    }
    const client = rows[0];
    if (client.status !== "active") {
      return res.status(403).json({ message: "Cliente no activo." });
    }
    await db.query("UPDATE clients SET last_login_at = NOW() WHERE id = ?", [client.id]);
    clearUserAuthCookie(res);
    const token = signToken({ id: client.id });
    setAuthCookie(res, token);
    await logAudit({
      req,
      action: "login",
      module: "auth",
      detail: `Login cliente ${client.full_name || client.email}`,
      clientId: client.id,
      userName: client.full_name
    });
    return res.json({
      ok: true,
      client: {
        ...client,
        permissions: ["module.soporte_tecnico"]
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al iniciar sesión." });
  }
});

router.get("/me", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const [rows] = await db.query(
      `SELECT id, full_name, email, status
      FROM clients
      WHERE id = ?
      LIMIT 1`,
      [token.id]
    );
    if (!rows.length) {
      return res.status(401).json({ message: "No autenticado." });
    }
    return res.json({
      ok: true,
      client: {
        ...rows[0],
        permissions: ["module.soporte_tecnico"]
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar cliente." });
  }
});

router.post("/logout", async (_req, res) => {
  await logAudit({
    req: _req,
    action: "logout",
    module: "auth",
    detail: "Logout cliente"
  });
  clearAuthCookie(res);
  return res.json({ ok: true });
});

export default router;
