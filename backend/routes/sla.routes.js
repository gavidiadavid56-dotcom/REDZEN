import { Router } from "express";
import { db } from "../db.js";

const router = Router();

const REQUIRED_SLA_TABLES = [
  "tickets",
  "ticket_statuses",
  "sla_rules",
  "sla_alerts"
];

const hasRequiredSlaTables = async (connection) => {
  const [rows] = await connection.query(
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME IN (?)`,
    [REQUIRED_SLA_TABLES]
  );

  const existingTables = new Set(rows.map((row) => String(row.TABLE_NAME || "").toLowerCase()));
  return REQUIRED_SLA_TABLES.every((tableName) => existingTables.has(tableName));
};

export const runSlaJob = async (force = false) => {
  const connection = await db.getConnection();
  try {
    const canRun = await hasRequiredSlaTables(connection);
    if (!canRun) {
      return { ok: true, skipped: true };
    }

    await connection.beginTransaction();

    const dueWhere = force
      ? "s.code != 'closed'"
      : "s.code != 'closed' AND t.due_at IS NULL";
    await connection.query(
      `UPDATE tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      JOIN sla_rules r ON r.priority_id = t.priority_id
      SET t.due_at = DATE_ADD(t.created_at, INTERVAL r.response_minutes MINUTE)
      WHERE ${dueWhere}`
    );

    await connection.query(
      `INSERT INTO sla_alerts (ticket_id, level, message, due_at)
      SELECT t.id, 'critico', 'SLA por vencer', t.due_at
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code != 'closed'
        AND t.due_at IS NOT NULL
        AND t.due_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 20 MINUTE)
        AND NOT EXISTS (
          SELECT 1
          FROM sla_alerts a
          WHERE a.ticket_id = t.id AND a.status = 'open'
        )`
    );

    await connection.commit();
    return { ok: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

router.get("/alerts", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        a.id,
        a.level,
        a.due_at,
        a.status,
        a.message,
        t.code AS ticket_code,
        t.title AS ticket_title
      FROM sla_alerts a
      LEFT JOIN tickets t ON t.id = a.ticket_id
      WHERE a.status = 'open'
      ORDER BY a.due_at ASC`
    );
    return res.json({ alerts: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar alertas SLA." });
  }
});

router.post("/run", async (req, res) => {
  try {
    const force = req.query.force === "true";
    await runSlaJob(force);
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al ejecutar SLA." });
  }
});

router.get("/rules", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        r.id,
        r.response_minutes,
        p.name AS priority_name
      FROM sla_rules r
      JOIN ticket_priorities p ON p.id = r.priority_id
      ORDER BY r.response_minutes ASC`
    );
    return res.json({ rules: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar reglas." });
  }
});

export default router;
