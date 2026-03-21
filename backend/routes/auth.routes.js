import { Router } from "express";
import crypto from "crypto";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";
import {
  parseCookies,
  verifyToken,
  fetchUserWithPermissions
} from "../utils/auth.js";

const router = Router();

const hashPassword = (password) =>
  crypto.createHash("sha256").update(password).digest("hex");

const signToken = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", process.env.AUTH_SECRET || "dev_secret")
    .update(body)
    .digest("base64url");
  return `${body}.${signature}`;
};

const setAuthCookie = (res, token) => {
  const cookie = [
    `auth=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax"
  ];
  res.setHeader("Set-Cookie", cookie.join("; "));
};

const clearClientAuthCookie = (res) => {
  res.setHeader(
    "Set-Cookie",
    "client_auth=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax"
  );
};

const clearAuthCookie = (res) => {
  res.setHeader(
    "Set-Cookie",
    "auth=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax"
  );
};

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "Email y contraseña son obligatorios." });
    }

    const passwordHash = hashPassword(String(password));
    const user = await fetchUserWithPermissions(
      "WHERE u.email = ? AND u.password_hash = ?",
      [email, passwordHash]
    );

    if (!user) {
      return res.status(401).json({ message: "Credenciales inválidas." });
    }

    if (user.status !== "active") {
      return res.status(403).json({ message: "Usuario no activo." });
    }

    await db.query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);

    clearClientAuthCookie(res);
    const token = signToken({ id: user.id });
    setAuthCookie(res, token);
    await logAudit({
      req,
      action: "login",
      module: "auth",
      detail: `Login usuario ${user.full_name || user.email}`,
      userId: user.id,
      userName: user.full_name
    });
    return res.json({ ok: true, user });
  } catch (error) {
    return res.status(500).json({ message: "Error al iniciar sesión." });
  }
});

router.get("/me", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }

    const user = await fetchUserWithPermissions("WHERE u.id = ?", [token.id]);
    if (!user) {
      return res.status(401).json({ message: "No autenticado." });
    }

    return res.json({ ok: true, user });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar usuario." });
  }
});

router.post("/logout", async (_req, res) => {
  await logAudit({
    req: _req,
    action: "logout",
    module: "auth",
    detail: "Logout usuario"
  });
  clearAuthCookie(res);
  return res.json({ ok: true });
});

export default router;
