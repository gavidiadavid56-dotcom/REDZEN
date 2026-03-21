import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import os from "os";
import crypto from "crypto";
import { db } from "./db.js";
import projectsRoutes from "./routes/projects.routes.js";
import usersRoutes from "./routes/users.routes.js";
import rolesRoutes from "./routes/roles.routes.js";
import ticketsRoutes from "./routes/tickets.routes.js";
import slaRoutes, { runSlaJob } from "./routes/sla.routes.js";
import kbRoutes from "./routes/kb.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import authRoutes from "./routes/auth.routes.js";
import reportesRoutes from "./routes/reportes.routes.js";
import clientsRoutes from "./routes/clients.routes.js";
import clientAuthRoutes from "./routes/client-auth.routes.js";
import auditoriaRoutes from "./routes/auditoria.routes.js";
import performance360Routes from "./routes/performance360.routes.js";
import { initPerformance360Schema } from "./performance360.schema.js";
import { initSecuritySchema } from "./security.schema.js";
import { initUserDeletionSchema } from "./users-delete.schema.js";
import competenciesRoutes from "./routes/competencies.routes.js";
import { initCompetenciesSchema } from "./competencies.schema.js";
import positionsRoutes from "./routes/positions.routes.js";
import { getAuthenticatedUser, userHasPermission } from "./utils/auth.js";

dotenv.config({ path: fileURLToPath(new URL(".env", import.meta.url)) });
try {
  await initPerformance360Schema();
  await initSecuritySchema();
  await initUserDeletionSchema();
  await initCompetenciesSchema();
} catch (error) {
  console.error(
    "No se pudo inicializar la base de datos al arrancar:",
    error?.message || error
  );
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

const uploadsRoot = fileURLToPath(new URL("../uploads/", import.meta.url));
const frontendRoot = fileURLToPath(new URL("../Frontend/", import.meta.url));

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

const hasValidAuthCookie = (req) => {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = verifyToken(cookies.auth);
  return Boolean(token?.id);
};

const hasValidAuthSession = async (req) => {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = verifyToken(cookies.auth);
  const userId = Number(token?.id);
  if (!Number.isFinite(userId) || userId <= 0) return false;

  const [rows] = await db.query(
    "SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1",
    [userId]
  );
  return Boolean(rows.length);
};

const isProtectedHtmlRequest = (reqPath) => {
  const normalized = String(reqPath || "").toLowerCase();
  if (!normalized.endsWith(".html")) return false;
  return normalized !== "/login.html";
};

const MODULE_HTML_PERMISSIONS = {
  "/org.html": "organizacion.ver",
  "/competencias.html": "competencias.ver",
  "/puestos.html": "puestos.ver",
  "/puestosedicion.html": "puestos.ver",
  "/evaluaciones.html": "evaluaciones.ver",
  "/permisos.html": "permisos.ver"
};

app.use(async (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();

  const normalizedPath = String(req.path || "").toLowerCase();
  const isHtmlRequest = req.path === "/" || normalizedPath.endsWith(".html");
  if (!isHtmlRequest) return next();

  try {
    const isAuthenticated = hasValidAuthCookie(req) ? await hasValidAuthSession(req) : false;

    if (req.path === "/") {
      return res.redirect("/login.html");
    }

    if (isProtectedHtmlRequest(req.path) && !isAuthenticated) {
      return res.redirect("/login.html");
    }

    const requiredPermission = MODULE_HTML_PERMISSIONS[normalizedPath];
    if (requiredPermission) {
      const user = await getAuthenticatedUser(req);
      if (!user || !userHasPermission(user, requiredPermission)) {
        return res.redirect("/home.html");
      }
    }

    return next();
  } catch {
    return res.redirect("/login.html");
  }
});

app.use("/uploads", express.static(uploadsRoot));
app.use(express.static(frontendRoot));

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/projects", projectsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/roles", rolesRoutes);
app.use("/api/tickets", ticketsRoutes);
app.use("/api/sla", slaRoutes);
app.use("/api/kb", kbRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/reportes", reportesRoutes);
app.use("/api/clients", clientsRoutes);
app.use("/api/client-auth", clientAuthRoutes);
app.use("/api/auditoria", auditoriaRoutes);
app.use("/api/performance360", performance360Routes);
app.use("/api/competencies", competenciesRoutes);
app.use("/api/positions", positionsRoutes);

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";

const getLocalIp = () => {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "localhost";
};

app.listen(port, host, () => {
  const ip = getLocalIp();
  console.log(`Backend corriendo en http://${ip}:${port}`);
});

const SLA_INTERVAL_MS = 5 * 60 * 1000;
setInterval(async () => {
  try {
    await runSlaJob(false);
  } catch (error) {
    console.error("SLA job error:", error?.message || error);
  }
}, SLA_INTERVAL_MS);
