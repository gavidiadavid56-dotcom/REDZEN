import { Router } from "express";
import { db } from "../db.js";
import { getAuthenticatedUser, userHasPermission } from "../utils/auth.js";

const router = Router();

const ensureEvaluationReportAccess = async (req, res) => {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ message: "No autenticado." });
    return null;
  }

  if (!userHasPermission(user, "evaluaciones.ver") && !userHasPermission(user, "evaluaciones.ver_todas")) {
    res.status(403).json({ message: "Sin permisos para ver reportes de evaluacion." });
    return null;
  }

  return user;
};

const buildFilters = (query) => {
  const filters = [];
  const params = [];

  const period = Number(query.period || 0);
  if (Number.isFinite(period) && period > 0) {
    filters.push("t.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)");
    params.push(period);
  }

  const teamId = Number(query.team_id || 0);
  if (Number.isFinite(teamId) && teamId > 0) {
    filters.push("u.team_id = ?");
    params.push(teamId);
  }

  const priority = query.priority;
  if (priority && priority !== "all") {
    if (Number.isFinite(Number(priority))) {
      filters.push("p.id = ?");
      params.push(Number(priority));
    } else {
      filters.push("LOWER(p.name) = LOWER(?)");
      params.push(String(priority));
    }
  }

  return {
    where: filters.length ? `WHERE ${filters.join(" AND ")}` : "",
    params
  };
};

router.get("/", async (req, res) => {
  try {
    const { where, params } = buildFilters(req.query);

    const [metricsRows] = await db.query(
      `SELECT
        COUNT(*) AS total_tickets,
        SUM(CASE WHEN s.code = 'closed' THEN 1 ELSE 0 END) AS resolved_total,
        SUM(CASE WHEN s.code = 'closed' THEN 0 ELSE 1 END) AS backlog_total,
        SUM(CASE WHEN s.code != 'closed' AND t.due_at IS NOT NULL AND t.due_at < NOW() THEN 1 ELSE 0 END) AS overdue_total,
        SUM(CASE WHEN s.code != 'closed' AND t.due_at IS NOT NULL AND t.due_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 20 MINUTE) THEN 1 ELSE 0 END) AS due_soon_total,
        AVG(CASE WHEN s.code = 'closed'
          THEN TIMESTAMPDIFF(MINUTE, t.created_at, COALESCE(t.updated_at, t.created_at))
        END) AS avg_minutes
      FROM tickets t
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      ${where}`,
      params
    );

    const [categoryRows] = await db.query(
      `SELECT
        COALESCE(c.name, 'Sin categoria') AS name,
        COUNT(*) AS total
      FROM tickets t
      LEFT JOIN ticket_categories c ON c.id = t.category_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      ${where}
      GROUP BY name
      ORDER BY total DESC
      LIMIT 6`,
      params
    );

    const [priorityRows] = await db.query(
      `SELECT
        COALESCE(p.name, 'Sin prioridad') AS name,
        COUNT(*) AS total
      FROM tickets t
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      ${where}
      GROUP BY name
      ORDER BY total DESC`,
      params
    );

    const [teamRows] = await db.query(
      `SELECT
        COALESCE(tm.name, 'Sin equipo') AS name,
        COUNT(*) AS total,
        SUM(CASE WHEN s.code = 'closed' THEN 1 ELSE 0 END) AS resolved
      FROM tickets t
      LEFT JOIN users u ON u.id = t.assigned_user_id
      LEFT JOIN teams tm ON tm.id = u.team_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      ${where}
      GROUP BY name
      ORDER BY total DESC`,
      params
    );

    const [agentRows] = await db.query(
      `SELECT
        COALESCE(u.full_name, 'Sin asignar') AS name,
        SUM(CASE WHEN s.code = 'closed' THEN 1 ELSE 0 END) AS resolved,
        COUNT(*) AS total
      FROM tickets t
      LEFT JOIN users u ON u.id = t.assigned_user_id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      ${where}
      GROUP BY name
      ORDER BY resolved DESC
      LIMIT 6`,
      params
    );

    const [overdueRows] = await db.query(
      `SELECT
        t.code,
        t.title,
        t.due_at,
        COALESCE(p.name, 'Sin prioridad') AS priority,
        COALESCE(u.full_name, 'Sin asignar') AS assignee
      FROM tickets t
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_priorities p ON p.id = t.priority_id
      LEFT JOIN users u ON u.id = t.assigned_user_id
      ${where}
      ${where ? "AND" : "WHERE"} s.code != 'closed'
        AND t.due_at IS NOT NULL
        AND t.due_at < NOW()
      ORDER BY t.due_at ASC
      LIMIT 6`,
      params
    );

    const [teams] = await db.query(
      "SELECT id, name FROM teams ORDER BY name ASC"
    );

    const [priorities] = await db.query(
      "SELECT id, name, level FROM ticket_priorities ORDER BY level ASC, name ASC"
    );

    const metrics = metricsRows[0] || {};
    const avgMinutes = Number(metrics.avg_minutes || 0);

    return res.json({
      metrics: {
        total_tickets: Number(metrics.total_tickets || 0),
        resolved_total: Number(metrics.resolved_total || 0),
        backlog_total: Number(metrics.backlog_total || 0),
        overdue_total: Number(metrics.overdue_total || 0),
        due_soon_total: Number(metrics.due_soon_total || 0),
        avg_minutes: Number.isFinite(avgMinutes) ? avgMinutes : 0
      },
      categories: categoryRows || [],
      priorities: priorityRows || [],
      teams: teamRows || [],
      agents: agentRows || [],
      overdue: overdueRows || [],
      meta: { teams, priorities }
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al generar reportes." });
  }
});

router.get("/calidad", async (req, res) => {
  try {
    const period = Number(req.query.period || 30);
    const userId = req.query.user_id && req.query.user_id !== "all" ? Number(req.query.user_id) : null;

    const ticketFilters = [];
    const ticketParams = [];
    const ratingFilters = [];
    const ratingParams = [];
    if (Number.isFinite(period) && period > 0) {
      ticketFilters.push("t.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)");
      ticketParams.push(period);
      ratingFilters.push("r.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)");
      ratingParams.push(period);
    }
    if (userId) {
      ticketFilters.push("u.id = ?");
      ticketParams.push(userId);
      ratingFilters.push("r.user_id = ?");
      ratingParams.push(userId);
    }
    const ticketWhere = ticketFilters.length ? `WHERE ${ticketFilters.join(" AND ")}` : "";
    const ratingWhere = ratingFilters.length ? `WHERE ${ratingFilters.join(" AND ")}` : "";
    const ratingJoin = Number.isFinite(period) && period > 0
      ? "AND r.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)"
      : "";

    const [userRows] = await db.query(
      `SELECT
        u.id,
        u.full_name AS name,
        COUNT(t.id) AS assigned_total,
        SUM(CASE WHEN s.code = 'closed' THEN 1 ELSE 0 END) AS attended_total,
        ROUND(AVG((r.q_experience + r.q_recommend + r.q_resolution) / 3), 2) AS avg_rating
      FROM users u
      LEFT JOIN tickets t ON t.assigned_user_id = u.id
      LEFT JOIN ticket_statuses s ON s.id = t.status_id
      LEFT JOIN ticket_ratings r ON r.ticket_id = t.id ${ratingJoin}
      ${ticketWhere}
      GROUP BY u.id
      ORDER BY avg_rating DESC, assigned_total DESC`,
      [...(ratingJoin ? [period] : []), ...ticketParams]
    );

    const [detailRows] = await db.query(
      `SELECT
        r.ticket_id,
        r.user_id,
        t.code AS ticket_code,
        c.full_name AS client_name,
        r.q_experience,
        r.q_recommend,
        r.q_resolution,
        ROUND((r.q_experience + r.q_recommend + r.q_resolution) / 3, 2) AS avg_rating
      FROM ticket_ratings r
      JOIN tickets t ON t.id = r.ticket_id
      LEFT JOIN clients c ON c.id = t.client_id
      LEFT JOIN users u ON u.id = r.user_id
      ${ratingWhere}
      ORDER BY r.created_at DESC
      LIMIT 300`,
      ratingParams
    );

    const [summaryRows] = await db.query(
      `SELECT
        COUNT(*) AS total_ratings,
        ROUND(AVG((q_experience + q_recommend + q_resolution) / 3), 2) AS avg_rating
      FROM ticket_ratings r
      JOIN tickets t ON t.id = r.ticket_id
      LEFT JOIN users u ON u.id = r.user_id
      ${ratingWhere}`,
      ratingParams
    );

    return res.json({
      users: userRows || [],
      details: detailRows || [],
      summary: summaryRows[0] || { total_ratings: 0, avg_rating: 0 }
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar reporte de calidad." });
  }
});

router.get("/evaluacion360", async (req, res) => {
  try {
    const authUser = await ensureEvaluationReportAccess(req, res);
    if (!authUser) return;

    const [reportRows] = await db.query(
      `SELECT
        e.evaluated_employee_id AS employee_id,
        e.period_label,
        MAX(emp.full_name) AS user_name,
        MAX(emp.position_title) AS position_title,
        MAX(emp.department) AS area_name,
        COUNT(DISTINCT e.id) AS evaluations_count,
        SUM(CASE WHEN item_stats.items_count > 0 THEN 1 ELSE 0 END) AS answered_evaluations,
        SUM(CASE WHEN item_stats.items_count > 0 AND TRIM(COALESCE(e.overall_comment, '')) <> '' THEN 1 ELSE 0 END) AS completed_evaluations,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 2) AS auto_avg,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'manager' THEN i.score END), 2) AS manager_avg,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'peer' THEN i.score END), 2) AS peer_avg,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'subordinate' THEN i.score END), 2) AS subordinate_avg,
        ROUND(AVG(i.score), 2) AS average_360
      FROM q360_evaluations e
      INNER JOIN q360_employees emp ON emp.id = e.evaluated_employee_id
      LEFT JOIN (
        SELECT evaluation_id, COUNT(*) AS items_count
        FROM q360_evaluation_items
        GROUP BY evaluation_id
      ) item_stats ON item_stats.evaluation_id = e.id
      LEFT JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      GROUP BY e.evaluated_employee_id, e.period_label
      ORDER BY MAX(emp.full_name) ASC, e.period_label DESC`
    );

    const [competencyRows] = await db.query(
      `SELECT
        e.evaluated_employee_id AS employee_id,
        e.period_label,
        c.name AS competency_name,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 2) AS auto_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'manager' THEN i.score END), 2) AS manager_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'peer' THEN i.score END), 2) AS peer_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'subordinate' THEN i.score END), 2) AS subordinate_score,
        ROUND(AVG(i.score), 2) AS average_score
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      GROUP BY e.evaluated_employee_id, e.period_label, c.id, c.name
      ORDER BY e.evaluated_employee_id ASC, e.period_label DESC, c.name ASC`
    );

    const competencyMap = new Map();
    competencyRows.forEach((row) => {
      const key = `${Number(row.employee_id)}|${String(row.period_label || "")}`;
      if (!competencyMap.has(key)) competencyMap.set(key, []);
      competencyMap.get(key).push({
        name: String(row.competency_name || "Competencia"),
        auto: Number(row.auto_score || 0),
        manager: Number(row.manager_score || 0),
        peer: Number(row.peer_score || 0),
        subordinate: Number(row.subordinate_score || 0),
        average: Number(row.average_score || 0)
      });
    });

    const reports = reportRows.map((row) => {
      const evaluationsCount = Number(row.evaluations_count || 0);
      const answeredEvaluations = Number(row.answered_evaluations || 0);
      const completedEvaluations = Number(row.completed_evaluations || 0);
      const status =
        answeredEvaluations <= 0
          ? "Pendiente"
          : completedEvaluations >= evaluationsCount && evaluationsCount > 0
            ? "Finalizada"
            : "En Proceso";

      const key = `${Number(row.employee_id)}|${String(row.period_label || "")}`;
      return {
        id: `${Number(row.employee_id)}-${String(row.period_label || "")}`,
        employee_id: Number(row.employee_id || 0),
        cycle: String(row.period_label || ""),
        area: String(row.area_name || "Sin area"),
        position: String(row.position_title || "Sin puesto"),
        user: String(row.user_name || "Sin nombre"),
        status,
        evaluations_count: evaluationsCount,
        auto_avg: Number(row.auto_avg || 0),
        manager_avg: Number(row.manager_avg || 0),
        peer_avg: Number(row.peer_avg || 0),
        subordinate_avg: Number(row.subordinate_avg || 0),
        average_360: Number(row.average_360 || 0),
        competencies: competencyMap.get(key) || []
      };
    });

    const [cyclesRows] = await db.query(
      "SELECT DISTINCT period_label FROM q360_evaluations WHERE period_label IS NOT NULL AND period_label <> '' ORDER BY period_label DESC"
    );
    const [areasRows] = await db.query(
      "SELECT DISTINCT department FROM q360_employees WHERE department IS NOT NULL AND department <> '' ORDER BY department ASC"
    );
    const [positionsRows] = await db.query(
      "SELECT DISTINCT position_title FROM q360_employees WHERE position_title IS NOT NULL AND position_title <> '' ORDER BY position_title ASC"
    );
    const [usersRows] = await db.query(
      "SELECT DISTINCT full_name FROM q360_employees WHERE full_name IS NOT NULL AND full_name <> '' ORDER BY full_name ASC"
    );

    return res.json({
      reports,
      meta: {
        cycles: cyclesRows.map((row) => String(row.period_label || "")).filter(Boolean),
        areas: areasRows.map((row) => String(row.department || "")).filter(Boolean),
        positions: positionsRows.map((row) => String(row.position_title || "")).filter(Boolean),
        users: usersRows.map((row) => String(row.full_name || "")).filter(Boolean),
        statuses: ["Pendiente", "En Proceso", "Finalizada"]
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Error al cargar reporte 360.",
      detail: error?.message || String(error)
    });
  }
});

export default router;
