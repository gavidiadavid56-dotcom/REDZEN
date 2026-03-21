import { Router } from "express";
import { db } from "../db.js";

const router = Router();

router.get("/agent-load", async (req, res) => {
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
      WHERE u.status = 'active'
      GROUP BY u.id
      ORDER BY active_tickets DESC, u.full_name ASC`
    );

    return res.json({ agents: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar agentes." });
  }
});

router.get("/summary", async (req, res) => {
  try {
    const [[totals]] = await db.query(
      `SELECT
        SUM(CASE WHEN s.code = 'closed' AND t.due_at IS NOT NULL AND t.updated_at <= t.due_at THEN 1 ELSE 0 END) AS closed_on_time,
        SUM(CASE WHEN s.code = 'closed' AND t.due_at IS NOT NULL THEN 1 ELSE 0 END) AS closed_with_due
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id`
    );

    const [[lastWeek]] = await db.query(
      `SELECT
        SUM(CASE WHEN t.due_at IS NOT NULL AND t.updated_at <= t.due_at THEN 1 ELSE 0 END) AS closed_on_time,
        SUM(CASE WHEN t.due_at IS NOT NULL THEN 1 ELSE 0 END) AS closed_with_due
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code = 'closed'
        AND t.updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
    );

    const [[prevWeek]] = await db.query(
      `SELECT
        SUM(CASE WHEN t.due_at IS NOT NULL AND t.updated_at <= t.due_at THEN 1 ELSE 0 END) AS closed_on_time,
        SUM(CASE WHEN t.due_at IS NOT NULL THEN 1 ELSE 0 END) AS closed_with_due
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code = 'closed'
        AND t.updated_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)
        AND t.updated_at < DATE_SUB(NOW(), INTERVAL 7 DAY)`
    );

    const [[mttrCurrent]] = await db.query(
      `SELECT
        AVG(TIMESTAMPDIFF(MINUTE, t.created_at, t.updated_at)) AS avg_minutes
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code = 'closed'
        AND t.updated_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
    );

    const [[mttrPrev]] = await db.query(
      `SELECT
        AVG(TIMESTAMPDIFF(MINUTE, t.created_at, t.updated_at)) AS avg_minutes
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code = 'closed'
        AND t.updated_at >= DATE_SUB(NOW(), INTERVAL 48 HOUR)
        AND t.updated_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)`
    );

    const [[risk]] = await db.query(
      `SELECT
        SUM(CASE WHEN t.due_at IS NOT NULL AND t.due_at < NOW() THEN 1 ELSE 0 END) AS overdue,
        SUM(CASE WHEN t.due_at IS NOT NULL AND t.due_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 20 MINUTE) THEN 1 ELSE 0 END) AS due_soon
      FROM tickets t
      JOIN ticket_statuses s ON s.id = t.status_id
      WHERE s.code != 'closed'`
    );

    const [alerts] = await db.query(
      `SELECT
        a.id,
        a.level,
        a.message,
        a.due_at,
        t.code AS ticket_code,
        t.title AS ticket_title
      FROM sla_alerts a
      JOIN tickets t ON t.id = a.ticket_id
      WHERE a.status = 'open'
      ORDER BY a.due_at ASC
      LIMIT 3`
    );

    const closedOnTime = Number(totals?.closed_on_time || 0);
    const closedWithDue = Number(totals?.closed_with_due || 0);
    const slaCompliance =
      closedWithDue > 0 ? Math.round((closedOnTime / closedWithDue) * 100) : 0;

    const lastOnTime = Number(lastWeek?.closed_on_time || 0);
    const lastTotal = Number(lastWeek?.closed_with_due || 0);
    const prevOnTime = Number(prevWeek?.closed_on_time || 0);
    const prevTotal = Number(prevWeek?.closed_with_due || 0);
    const lastPercent = lastTotal > 0 ? (lastOnTime / lastTotal) * 100 : 0;
    const prevPercent = prevTotal > 0 ? (prevOnTime / prevTotal) * 100 : 0;
    const slaTrend = Math.round(lastPercent - prevPercent);

    const mttrMinutes = Number(mttrCurrent?.avg_minutes || 0);
    const mttrPrevMinutes = Number(mttrPrev?.avg_minutes || 0);
    const mttrTrend = mttrPrevMinutes
      ? Math.round(((mttrMinutes - mttrPrevMinutes) / mttrPrevMinutes) * 100)
      : 0;

    const overdue = Number(risk?.overdue || 0);
    const dueSoon = Number(risk?.due_soon || 0);
    const riskTotal = overdue + dueSoon;

    return res.json({
      sla: { compliance: slaCompliance, trend: slaTrend },
      mttr: { minutes: Math.round(mttrMinutes), trend: mttrTrend },
      risk: { total: riskTotal, overdue, dueSoon },
      alerts: alerts || []
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar dashboard." });
  }
});

export default router;
