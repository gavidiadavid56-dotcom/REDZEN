import crypto from "crypto";
import { db } from "../db.js";

const AUTH_SECRET = process.env.AUTH_SECRET || "dev_secret";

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

const resolveActor = async (req, provided = {}) => {
  const actor = {
    userId: provided.userId ?? null,
    clientId: provided.clientId ?? null,
    userName: provided.userName ?? null
  };

  if (!actor.userId && !actor.clientId && req?.headers?.cookie) {
    const cookies = parseCookies(req.headers.cookie || "");
    const userToken = verifyToken(cookies.auth);
    const clientToken = verifyToken(cookies.client_auth);
    if (userToken?.id) actor.userId = Number(userToken.id);
    if (clientToken?.id) actor.clientId = Number(clientToken.id);
  }

  if (!actor.userName && actor.userId) {
    const [rows] = await db.query(
      "SELECT full_name FROM users WHERE id = ? LIMIT 1",
      [actor.userId]
    );
    if (rows.length) actor.userName = rows[0].full_name;
  }

  if (!actor.userName && actor.clientId) {
    const [rows] = await db.query(
      "SELECT full_name FROM clients WHERE id = ? LIMIT 1",
      [actor.clientId]
    );
    if (rows.length) actor.userName = rows[0].full_name;
  }

  return actor;
};

export const logAudit = async ({
  req,
  action,
  module,
  detail,
  userId,
  clientId,
  userName
}) => {
  try {
    const actor = await resolveActor(req, { userId, clientId, userName });
    const ipHeader = req?.headers?.["x-forwarded-for"];
    const ip = Array.isArray(ipHeader)
      ? ipHeader[0]
      : String(ipHeader || req?.socket?.remoteAddress || "").split(",")[0].trim();
    const userAgent = req?.headers?.["user-agent"] || null;

    await db.query(
      `INSERT INTO audit_logs
        (user_id, client_id, user_name, action, module, detail, ip, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actor.userId,
        actor.clientId,
        actor.userName,
        action,
        module,
        detail || null,
        ip || null,
        userAgent
      ]
    );
  } catch {
    // No bloquear la operacion principal si falla la auditoria.
  }
};
