import { Router } from "express";
import { db } from "../db.js";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const range = Math.max(1, Number(req.query.range || 7));
    const module = req.query.module || null;
    const action = req.query.action || null;

    const filters = ["created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)"];
    const params = [range];

    if (module) {
      filters.push("module = ?");
      params.push(module);
    }
    if (action) {
      filters.push("action = ?");
      params.push(action);
    }

    const [rows] = await db.query(
      `SELECT
        l.created_at,
        COALESCE(l.user_name, u.full_name, c.full_name) AS user,
        l.action,
        l.module,
        l.detail,
        l.ip
      FROM audit_logs l
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN clients c ON c.id = l.client_id
      WHERE ${filters.join(" AND ")}
      ORDER BY l.created_at DESC
      LIMIT 500`,
      params
    );

    return res.json({ events: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar auditoria." });
  }
});

export default router;
