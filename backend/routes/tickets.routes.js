import { Router } from "express";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";

const router = Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, "..", "..", "uploads");
const upload = multer({ dest: uploadsDir });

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

const statusColor = (code) => {
  switch (code) {
    case "new":
      return "amber";
    case "progress":
      return "green";
    case "wait":
      return "gray";
    case "finish_request":
      return "amber";
    case "closed":
      return "gray";
    default:
      return "gray";
  }
};

const mapTicketRow = (row) => ({
  ...row,
  status_color: statusColor(row.status_code),
  category: row.category_name,
  priority: row.priority_name,
  assignee: row.assignee_name
});

router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        t.id,
        t.code,
        t.title,
        t.description,
        c.name AS category_name,
        p.name AS priority_name,
        s.code AS status_code,
        s.name AS status_label,
        u.full_name AS assignee_name
      FROM tickets t
      LEFT JOIN ticket_categories c ON c.id = t.category_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      ORDER BY t.id DESC`
    );

    const tickets = rows.map(mapTicketRow);

    return res.json({ tickets });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar tickets." });
  }
});

router.get("/meta", async (_req, res) => {
  try {
    const [categories] = await db.query(
      "SELECT id, name FROM ticket_categories ORDER BY name ASC"
    );
    const [priorities] = await db.query(
      "SELECT id, name, level FROM ticket_priorities ORDER BY level ASC, name ASC"
    );
    return res.json({ categories, priorities });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar metadatos." });
  }
});

router.get("/client", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const clientId = Number(token.id);
    const [rows] = await db.query(
      `SELECT
        t.id,
        t.code,
        t.title,
        t.description,
        t.created_at,
        c.name AS category_name,
        p.name AS priority_name,
        s.code AS status_code,
        s.name AS status_label,
        u.full_name AS assignee_name
      FROM tickets t
      LEFT JOIN ticket_categories c ON c.id = t.category_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      WHERE t.client_id = ?
      ORDER BY t.id DESC`,
      [clientId]
    );
    const tickets = rows.map(mapTicketRow);
    return res.json({ tickets });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar tickets." });
  }
});

router.get("/client/experience", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const clientId = Number(token.id);

    const [[ticketStats]] = await db.query(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN s.code = 'closed' THEN 1 ELSE 0 END) AS resolved,
        SUM(CASE WHEN s.code = 'closed' THEN 0 ELSE 1 END) AS open
      FROM tickets t
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      WHERE t.client_id = ?`,
      [clientId]
    );

    const [[ratingSummary]] = await db.query(
      `SELECT
        COUNT(*) AS total_ratings,
        ROUND(AVG((q_experience + q_recommend + q_resolution) / 3), 2) AS avg_rating
      FROM ticket_ratings r
      JOIN tickets t ON t.id = r.ticket_id
      WHERE t.client_id = ?`,
      [clientId]
    );

    const [breakdownRows] = await db.query(
      `SELECT
        LEAST(
          GREATEST(
            ROUND(((r.q_experience + r.q_recommend + r.q_resolution) / 3) / 2, 0) * 2,
            2
          ),
          10
        ) AS stars,
        COUNT(*) AS total
      FROM ticket_ratings r
      JOIN tickets t ON t.id = r.ticket_id
      WHERE t.client_id = ?
      GROUP BY stars
      ORDER BY stars DESC`,
      [clientId]
    );

    const [[lastRating]] = await db.query(
      `SELECT
        t.code AS ticket_code,
        t.title AS ticket_title,
        r.created_at,
        ROUND((r.q_experience + r.q_recommend + r.q_resolution) / 3, 2) AS avg_rating
      FROM ticket_ratings r
      JOIN tickets t ON t.id = r.ticket_id
      WHERE t.client_id = ?
      ORDER BY r.created_at DESC
      LIMIT 1`,
      [clientId]
    );

    return res.json({
      stats: {
        total: Number(ticketStats?.total || 0),
        resolved: Number(ticketStats?.resolved || 0),
        open: Number(ticketStats?.open || 0)
      },
      ratings: {
        total: Number(ratingSummary?.total_ratings || 0),
        avg: Number(ratingSummary?.avg_rating || 0)
      },
      breakdown: breakdownRows || [],
      last: lastRating || null
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar experiencia." });
  }
});

router.post("/client/:id/rating", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const ticketId = Number(req.params.id);
    const { q_experience, q_recommend, q_resolution } = req.body || {};
    const scores = [q_experience, q_recommend, q_resolution].map((v) => Number(v));
    const allowedScores = new Set([2, 4, 6, 8, 10]);
    if (scores.some((v) => !Number.isFinite(v) || !allowedScores.has(v))) {
      return res.status(400).json({ message: "Calificación inválida." });
    }

    const [rows] = await db.query(
      `SELECT id, assigned_user_id
      FROM tickets
      WHERE id = ? AND client_id = ?
      LIMIT 1`,
      [ticketId, Number(token.id)]
    );
    if (!rows.length) {
      return res.status(403).json({ message: "Sin acceso al ticket." });
    }
    const ticket = rows[0];

    await db.query(
      `INSERT INTO ticket_ratings
        (ticket_id, client_id, user_id, q_experience, q_recommend, q_resolution)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        q_experience = VALUES(q_experience),
        q_recommend = VALUES(q_recommend),
        q_resolution = VALUES(q_resolution),
        created_at = CURRENT_TIMESTAMP`,
      [
        ticketId,
        Number(token.id),
        ticket.assigned_user_id || null,
        scores[0],
        scores[1],
        scores[2]
      ]
    );

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al guardar calificación." });
  }
});

router.get("/client/:id/rating", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const ticketId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT id
      FROM ticket_ratings
      WHERE ticket_id = ? AND client_id = ?
      LIMIT 1`,
      [ticketId, Number(token.id)]
    );
    return res.json({ rated: rows.length > 0 });
  } catch (error) {
    return res.status(500).json({ message: "Error al validar calificación." });
  }
});

router.get("/client/:id/messages", async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const ticketId = Number(req.params.id);
    const [ownership] = await db.query(
      "SELECT id FROM tickets WHERE id = ? AND client_id = ? LIMIT 1",
      [ticketId, Number(token.id)]
    );
    if (!ownership.length) {
      return res.status(403).json({ message: "Sin acceso al ticket." });
    }
    const [rows] = await db.query(
      `SELECT
        m.id,
        m.sender_type,
        m.message,
        m.created_at,
        m.user_id,
        CASE
          WHEN m.sender_type = 'agent' THEN COALESCE(u.full_name, ua.full_name)
          ELSE c.full_name
        END AS sender_name
      FROM ticket_messages m
      JOIN tickets t ON t.id = m.ticket_id
      LEFT JOIN users u ON u.id = m.user_id
      LEFT JOIN users ua ON ua.id = t.assigned_user_id
      LEFT JOIN clients c ON c.id = t.client_id
      WHERE m.ticket_id = ?
      ORDER BY m.created_at ASC`,
      [ticketId]
    );
    return res.json({ messages: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar mensajes." });
  }
});

router.post("/client/:id/messages", upload.array("attachments", 5), async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    const ticketId = Number(req.params.id);
    const { message } = req.body || {};
    const files = Array.isArray(req.files) ? req.files : [];
    if (!message && !files.length) {
      return res.status(400).json({ message: "Mensaje o archivo requerido." });
    }
    const [ownership] = await db.query(
      "SELECT id FROM tickets WHERE id = ? AND client_id = ? LIMIT 1",
      [ticketId, Number(token.id)]
    );
    if (!ownership.length) {
      return res.status(403).json({ message: "Sin acceso al ticket." });
    }
    const finalMessage =
      message ||
      (files.length
        ? `Adjuntos: ${files.map((file) => file.originalname).join(", ")}`
        : "");
    await db.query(
      "INSERT INTO ticket_messages (ticket_id, user_id, sender_type, message) VALUES (?, NULL, 'client', ?)",
      [ticketId, finalMessage]
    );

    if (files.length) {
      const values = files.map((file) => [
        ticketId,
        file.originalname,
        `/uploads/${file.filename}`,
        file.mimetype,
        file.size
      ]);
      await db.query(
        `INSERT INTO ticket_attachments
          (ticket_id, file_name, file_path, mime_type, size)
        VALUES ?`,
        [values]
      );
    }
    await logAudit({
      req,
      action: "create",
      module: "tickets",
      detail: `Mensaje cliente ticket ${ticketId}`,
      clientId: Number(token.id)
    });
    return res.status(201).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al guardar mensaje." });
  }
});

router.post("/client", upload.single("attachment"), async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const token = verifyToken(cookies.client_auth);
    if (!token?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }

    const { title, description, category_id, priority_id } = req.body || {};
    if (!title || !priority_id) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    const [[statusRow]] = await db.query(
      "SELECT id FROM ticket_statuses WHERE code = 'new' LIMIT 1"
    );
    if (!statusRow) {
      return res.status(400).json({ message: "Estado inicial no encontrado." });
    }

    const code = `CLI-${Date.now().toString(36).toUpperCase()}`;
    const [result] = await db.query(
      `INSERT INTO tickets
        (code, title, description, category_id, priority_id, status_id, client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        code,
        title,
        description || null,
        category_id ? Number(category_id) : null,
        Number(priority_id),
        statusRow.id,
        Number(token.id)
      ]
    );

    if (req.file) {
      await db.query(
        `INSERT INTO ticket_attachments
          (ticket_id, file_name, file_path, mime_type, size)
        VALUES (?, ?, ?, ?, ?)`,
        [
          result.insertId,
          req.file.originalname,
          `/uploads/${req.file.filename}`,
          req.file.mimetype,
          req.file.size
        ]
      );
    }

    await logAudit({
      req,
      action: "create",
      module: "tickets",
      detail: `Ticket ${code} creado`,
      clientId: Number(token.id)
    });

    return res.status(201).json({ ok: true, id: result.insertId, code });
  } catch (error) {
    return res.status(500).json({ message: "Error al crear ticket." });
  }
});

router.get("/assigned-summary", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        u.id,
        u.full_name,
        u.status,
        SUM(CASE WHEN s.code IS NULL THEN 0 WHEN s.code = 'closed' THEN 0 ELSE 1 END) AS active_tickets
      FROM users u
      LEFT JOIN tickets t ON t.assigned_user_id = u.id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      GROUP BY u.id
      ORDER BY active_tickets DESC, u.full_name ASC`
    );

    return res.json({ users: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar resumen de tickets." });
  }
});

router.get("/assigned/:userId", async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const [rows] = await db.query(
      `SELECT
        t.id,
        t.code,
        t.title,
        t.description,
        c.name AS category_name,
        p.name AS priority_name,
        s.code AS status_code,
        s.name AS status_label,
        u.full_name AS assignee_name
      FROM tickets t
      LEFT JOIN ticket_categories c ON c.id = t.category_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      WHERE t.assigned_user_id = ?
      ORDER BY t.id DESC`,
      [userId]
    );

    const tickets = rows.map(mapTicketRow);
    return res.json({ tickets });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar tickets asignados." });
  }
});

router.get("/:id/messages", async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT
        m.id,
        m.sender_type,
        m.message,
        m.created_at,
        m.user_id,
        u.full_name AS user_name
      FROM ticket_messages m
      LEFT JOIN users u ON u.id = m.user_id
      WHERE m.ticket_id = ?
      ORDER BY m.created_at ASC`,
      [ticketId]
    );
    return res.json({ messages: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar mensajes." });
  }
});

router.get("/:id/attachments", async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT id, file_name, file_path, mime_type, size, created_at
      FROM ticket_attachments
      WHERE ticket_id = ?
      ORDER BY created_at DESC`,
      [ticketId]
    );
    return res.json({ attachments: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar adjuntos." });
  }
});

router.get("/attachments/:id", async (req, res) => {
  try {
    const attachmentId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT
        a.id,
        a.ticket_id,
        a.file_name,
        a.file_path,
        a.mime_type,
        t.client_id
      FROM ticket_attachments a
      JOIN tickets t ON t.id = a.ticket_id
      WHERE a.id = ?
      LIMIT 1`,
      [attachmentId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Adjunto no encontrado." });
    }

    const attachment = rows[0];
    const cookies = parseCookies(req.headers.cookie || "");
    const userToken = verifyToken(cookies.auth);
    const clientToken = verifyToken(cookies.client_auth);
    if (!userToken?.id && !clientToken?.id) {
      return res.status(401).json({ message: "No autenticado." });
    }
    if (clientToken?.id && Number(clientToken.id) !== Number(attachment.client_id)) {
      return res.status(403).json({ message: "Sin acceso al adjunto." });
    }

    const fileName = path.basename(attachment.file_path || "");
    const fileAbsolute = path.resolve(uploadsDir, fileName);
    res.setHeader("Content-Type", attachment.mime_type || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${attachment.file_name || "adjunto"}"`
    );
    return res.sendFile(fileAbsolute);
  } catch (error) {
    return res.status(500).json({ message: "Error al descargar adjunto." });
  }
});

router.post("/:id/messages", upload.array("attachments", 5), async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    const { user_id, message } = req.body;
    const files = Array.isArray(req.files) ? req.files : [];
    if (!message && !files.length) {
      return res.status(400).json({ message: "Mensaje o archivo requerido." });
    }
    const finalMessage =
      message ||
      (files.length
        ? `Adjuntos: ${files.map((file) => file.originalname).join(", ")}`
        : "");
    await db.query(
      "INSERT INTO ticket_messages (ticket_id, user_id, sender_type, message) VALUES (?, ?, 'agent', ?)",
      [ticketId, user_id || null, finalMessage]
    );
    if (files.length) {
      const values = files.map((file) => [
        ticketId,
        file.originalname,
        `/uploads/${file.filename}`,
        file.mimetype,
        file.size
      ]);
      await db.query(
        `INSERT INTO ticket_attachments
          (ticket_id, file_name, file_path, mime_type, size)
        VALUES ?`,
        [values]
      );
    }
    await logAudit({
      req,
      action: "create",
      module: "tickets",
      detail: `Mensaje agente ticket ${ticketId}`,
      userId: user_id || null
    });
    return res.status(201).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al guardar mensaje." });
  }
});

router.patch("/:id/assign", async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    const { user_id } = req.body;

    await db.query(
      "UPDATE tickets SET assigned_user_id = ? WHERE id = ?",
      [user_id || null, ticketId]
    );

    await logAudit({
      req,
      action: "update",
      module: "tickets",
      detail: `Asignacion ticket ${ticketId} -> ${user_id || "sin asignar"}`
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al asignar usuario." });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const ticketId = Number(req.params.id);
    const { status } = req.body;
    const [rows] = await db.query(
      "SELECT id FROM ticket_statuses WHERE code = ? LIMIT 1",
      [status]
    );

    if (!rows.length) {
      return res.status(400).json({ message: "Estado no valido." });
    }

    await db.query(
      "UPDATE tickets SET status_id = ? WHERE id = ?",
      [rows[0].id, ticketId]
    );

    await logAudit({
      req,
      action: "update",
      module: "tickets",
      detail: `Cambio de estado ticket ${ticketId} -> ${status}`
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al actualizar estado." });
  }
});

export default router;
