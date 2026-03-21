import crypto from "crypto";
import { db } from "../db.js";

const AUTH_SECRET = process.env.AUTH_SECRET || "dev_secret";

export const parseCookies = (cookieHeader = "") =>
  cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, item) => {
      const [key, ...rest] = item.split("=");
      acc[key] = decodeURIComponent(rest.join("="));
      return acc;
    }, {});

export const verifyToken = (token) => {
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

export const fetchUserWithPermissions = async (whereClause, params) => {
  const [rows] = await db.query(
    `SELECT
      u.id,
      u.full_name,
      u.email,
      u.status,
      GROUP_CONCAT(DISTINCT effective_permissions.perm_key SEPARATOR ',') AS permissions
    FROM users u
    LEFT JOIN (
      SELECT
        ur.user_id,
        p.perm_key
      FROM user_roles ur
      INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
      INNER JOIN permissions p ON p.id = rp.permission_id
      UNION
      SELECT
        up.user_id,
        p.perm_key
      FROM user_permissions up
      INNER JOIN permissions p ON p.id = up.permission_id
    ) effective_permissions ON effective_permissions.user_id = u.id
    ${whereClause}
    GROUP BY u.id
    LIMIT 1`,
    params
  );
  if (!rows.length) return null;
  const user = rows[0];
  return {
    id: Number(user.id),
    full_name: user.full_name,
    email: user.email,
    status: user.status,
    permissions: user.permissions ? user.permissions.split(",").filter(Boolean) : []
  };
};

export const getAuthenticatedUser = async (req) => {
  if (req.authUser) return req.authUser;
  const cookies = parseCookies(req.headers.cookie || "");
  const token = verifyToken(cookies.auth);
  if (!token?.id) return null;
  const user = await fetchUserWithPermissions("WHERE u.id = ?", [token.id]);
  if (user) req.authUser = user;
  return user;
};

export const userHasPermission = (user, permissionKey) =>
  Array.isArray(user?.permissions) && user.permissions.includes(permissionKey);

export const requirePermission = (permissionKey) => async (req, res, next) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ message: "No autenticado." });
    }
    if (!userHasPermission(user, permissionKey)) {
      return res.status(403).json({ message: "Sin permisos para realizar esta accion." });
    }
    return next();
  } catch {
    return res.status(500).json({ message: "Error al validar permisos." });
  }
};

export const requireAnyPermission = (permissionKeys) => async (req, res, next) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ message: "No autenticado." });
    }
    if (!Array.isArray(permissionKeys) || !permissionKeys.some((key) => userHasPermission(user, key))) {
      return res.status(403).json({ message: "Sin permisos para acceder a este modulo." });
    }
    return next();
  } catch {
    return res.status(500).json({ message: "Error al validar permisos." });
  }
};
