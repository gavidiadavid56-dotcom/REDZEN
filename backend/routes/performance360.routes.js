import { Router } from "express";
import { db } from "../db.js";
import { getAuthenticatedUser, userHasPermission } from "../utils/auth.js";

const router = Router();

const RELATIONSHIPS = ["self", "manager", "peer", "subordinate"];
const SKILL_TYPES = ["soft", "hard"];
const ACTION_TYPES = ["corrective", "preventive"];
const PLAN_STATUSES = ["open", "in_progress", "done"];
const MANAGER_COLUMN_CANDIDATES = [
  "manager_id",
  "direct_manager_id",
  "leader_id",
  "supervisor_id",
  "reports_to_user_id"
];

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeTextKey = (value) => String(value || "").trim().toLowerCase();
const splitRoleNames = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const resolveQ360EmployeeIdForUser = async (user) => {
  if (!user) return null;
  const email = String(user.email || "").trim();
  const fullName = String(user.full_name || "").trim();

  if (email) {
    const [rowsByEmail] = await db.query(
      "SELECT id FROM q360_employees WHERE email = ? LIMIT 1",
      [email]
    );
    if (rowsByEmail.length) return Number(rowsByEmail[0].id);
  }

  if (fullName) {
    const [rowsByName] = await db.query(
      "SELECT id FROM q360_employees WHERE full_name = ? LIMIT 1",
      [fullName]
    );
    if (rowsByName.length) return Number(rowsByName[0].id);
  }

  return null;
};

const getEvaluationAccessScope = async (req) => {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return { authUser: null, canViewAll: false, evaluatorEmployeeId: null };
  }

  const canViewAll = userHasPermission(authUser, "evaluaciones.ver_todas");
  const evaluatorEmployeeId = canViewAll ? null : await resolveQ360EmployeeIdForUser(authUser);
  return { authUser, canViewAll, evaluatorEmployeeId };
};

const ensureEvaluationAccess = async (req, evaluationId, { allowEdit = false } = {}) => {
  const scope = await getEvaluationAccessScope(req);
  if (!scope.authUser) {
    return { status: 401, payload: { message: "No autenticado." } };
  }

  const [rows] = await db.query(
    `SELECT id, evaluator_employee_id, evaluator_name
     FROM q360_evaluations
     WHERE id = ?
     LIMIT 1`,
    [evaluationId]
  );

  if (!rows.length) {
    return { status: 404, payload: { message: "Evaluacion no encontrada." } };
  }

  if (scope.canViewAll) {
    if (allowEdit && !userHasPermission(scope.authUser, "evaluaciones.editar")) {
      return { status: 403, payload: { message: "Sin permisos para editar evaluaciones." } };
    }
    return { status: 200, scope };
  }

  const evaluation = rows[0];
  const ownByEmployeeId =
    scope.evaluatorEmployeeId && Number(evaluation.evaluator_employee_id) === Number(scope.evaluatorEmployeeId);
  const ownByName =
    String(evaluation.evaluator_name || "").trim().toLowerCase() ===
    String(scope.authUser.full_name || "").trim().toLowerCase();

  if (!ownByEmployeeId && !ownByName) {
    return { status: 403, payload: { message: "Solo puedes acceder a las evaluaciones que debes realizar." } };
  }

  return { status: 200, scope };
};

const getManagerColumnName = async (executor) => {
  const [rows] = await executor.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'`
  );

  const columnNames = rows.map((row) => row.COLUMN_NAME);
  return (
    MANAGER_COLUMN_CANDIDATES.find((columnName) =>
      columnNames.includes(columnName)
    ) || null
  );
};

const syncCatalogsFromCore = async (connection) => {
  const [userRows] = await connection.query(
    `SELECT
      u.id,
      MAX(u.full_name) AS full_name,
      MAX(u.email) AS email,
      MAX(r.name) AS position_title,
      MAX(t.name) AS department,
      MAX(u.status) AS user_status
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
    LEFT JOIN roles r ON r.id = ur.role_id
    LEFT JOIN teams t ON t.id = u.team_id
    GROUP BY u.id
    ORDER BY u.id ASC`
  );

  let employeesCreated = 0;
  for (const row of userRows) {
    const fullName = String(row.full_name || "").trim();
    const email = String(row.email || "").trim() || null;
    const positionTitle = String(row.position_title || "").trim() || null;
    const department = String(row.department || "").trim() || null;
    const active = String(row.user_status || "").toLowerCase() === "active" ? 1 : 0;

    if (!fullName) continue;

    let existingRows = [];
    if (email) {
      [existingRows] = await connection.query(
        "SELECT id FROM q360_employees WHERE email = ? LIMIT 1",
        [email]
      );
    }

    if (!existingRows.length) {
      [existingRows] = await connection.query(
        `SELECT id
         FROM q360_employees
         WHERE full_name = ?
           AND IFNULL(department, '') = IFNULL(?, '')
         LIMIT 1`,
        [fullName, department]
      );
    }

    if (existingRows.length) continue;

    await connection.query(
      `INSERT INTO q360_employees
        (full_name, email, position_title, department, active)
      VALUES (?, ?, ?, ?, ?)`,
      [fullName, email, positionTitle, department, active]
    );
    employeesCreated += 1;
  }

  const [competencyRows] = await connection.query(
    `SELECT
      id,
      name,
      description,
      type,
      status
    FROM competencies
    ORDER BY id ASC`
  );

  let competenciesCreated = 0;
  for (const row of competencyRows) {
    const name = String(row.name || "").trim();
    const description = String(row.description || "").trim() || null;
    const skillType = String(row.type || "").toLowerCase() === "dura" ? "hard" : "soft";
    const active = String(row.status || "").toLowerCase() === "activo" ? 1 : 0;

    if (!name) continue;

    const [existingRows] = await connection.query(
      "SELECT id FROM q360_competencies WHERE name = ? LIMIT 1",
      [name]
    );
    if (existingRows.length) continue;

    await connection.query(
      `INSERT INTO q360_competencies
        (name, skill_type, description, target_score, active)
      VALUES (?, ?, ?, ?, ?)`,
      [name, skillType, description, 4, active]
    );
    competenciesCreated += 1;
  }

  return {
    employees_created: employeesCreated,
    competencies_created: competenciesCreated
  };
};

const parseEmployeeFilter = (req) => {
  const employeeId = toNumber(req.query.employee_id);
  if (!employeeId) {
    return { clause: "", params: [] };
  }
  return { clause: "WHERE e.evaluated_employee_id = ?", params: [employeeId] };
};

router.get("/catalogs", (_req, res) => {
  return res.json({
    relationships: RELATIONSHIPS,
    skill_types: SKILL_TYPES,
    action_types: ACTION_TYPES,
    plan_statuses: PLAN_STATUSES,
    score_scale: [1, 2, 3, 4, 5]
  });
});

router.post("/bootstrap-catalogs", async (_req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const syncResult = await syncCatalogsFromCore(connection);

    await connection.commit();
    return res.json(syncResult);
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({
      message: "No se pudieron sincronizar los catalogos de evaluacion.",
      detail: error?.message || String(error)
    });
  } finally {
    connection.release();
  }
});

router.post("/evaluations/auto-generate", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const periodLabel = String(req.body?.period_label || "").trim();
    if (!periodLabel) {
      return res.status(400).json({ message: "El ciclo (period_label) es obligatorio." });
    }

    const includeSelf = req.body?.include_self !== false;
    const includeManager = req.body?.include_manager !== false;
    const includePeers = req.body?.include_peers !== false;
    const includeSubordinates = req.body?.include_subordinates !== false;

    await connection.beginTransaction();
    const syncResult = await syncCatalogsFromCore(connection);
    const managerColumn = await getManagerColumnName(connection);
    const managerSelect = managerColumn ? `u.${managerColumn} AS manager_id,` : "NULL AS manager_id,";

    const [userRows] = await connection.query(
      `SELECT
        u.id,
        MAX(u.full_name) AS full_name,
        MAX(u.email) AS email,
        MAX(u.status) AS user_status,
        MAX(t.name) AS team_name,
        ${managerSelect}
        GROUP_CONCAT(DISTINCT r.name SEPARATOR ', ') AS role_names
      FROM users u
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      LEFT JOIN teams t ON t.id = u.team_id
      GROUP BY u.id
      ORDER BY u.id ASC`
    );

    const usersForCycle = userRows.filter((row) =>
      Boolean(String(row.full_name || "").trim())
    );

    const [q360EmployeesRows] = await connection.query(
      "SELECT id, full_name, email FROM q360_employees"
    );
    const [existingRows] = await connection.query(
      `SELECT
        evaluated_employee_id,
        evaluator_employee_id,
        evaluator_name,
        evaluator_relationship
      FROM q360_evaluations
      WHERE period_label = ?`,
      [periodLabel]
    );

    const employeeIdByEmail = new Map();
    const employeeIdByName = new Map();
    q360EmployeesRows.forEach((row) => {
      const emailKey = normalizeTextKey(row.email);
      const nameKey = normalizeTextKey(row.full_name);
      if (emailKey && !employeeIdByEmail.has(emailKey)) {
        employeeIdByEmail.set(emailKey, Number(row.id));
      }
      if (nameKey && !employeeIdByName.has(nameKey)) {
        employeeIdByName.set(nameKey, Number(row.id));
      }
    });

    const existingKeys = new Set(
      existingRows.map((row) =>
        [
          Number(row.evaluated_employee_id) || 0,
          Number(row.evaluator_employee_id) || 0,
          normalizeTextKey(row.evaluator_name),
          String(row.evaluator_relationship || "")
        ].join("|")
      )
    );

    const usersById = new Map();
    const peersByManagerId = new Map();
    const subordinatesByManagerId = new Map();
    usersForCycle.forEach((row) => {
      const user = {
        id: Number(row.id),
        full_name: String(row.full_name || "").trim(),
        email: String(row.email || "").trim(),
        team_name: String(row.team_name || "").trim(),
        user_status: String(row.user_status || "").trim(),
        manager_id: toNumber(row.manager_id),
        role_names: String(row.role_names || "")
      };
      usersById.set(user.id, user);
      if (user.manager_id) {
        if (!peersByManagerId.has(user.manager_id)) peersByManagerId.set(user.manager_id, []);
        peersByManagerId.get(user.manager_id).push(user);

        if (!subordinatesByManagerId.has(user.manager_id)) subordinatesByManagerId.set(user.manager_id, []);
        subordinatesByManagerId.get(user.manager_id).push(user);
      }
    });

    const resolveEmployeeId = (user) => {
      const emailKey = normalizeTextKey(user?.email);
      if (emailKey && employeeIdByEmail.has(emailKey)) return employeeIdByEmail.get(emailKey);
      const nameKey = normalizeTextKey(user?.full_name);
      if (nameKey && employeeIdByName.has(nameKey)) return employeeIdByName.get(nameKey);
      return null;
    };

    const ensureQ360EmployeeId = async (user) => {
      const existingId = resolveEmployeeId(user);
      if (existingId) return existingId;

      const fullName = String(user?.full_name || "").trim() || "Sin nombre";
      const email = String(user?.email || "").trim() || null;
      const roleName = splitRoleNames(String(user?.role_names || ""))[0] || null;
      const teamName = String(user?.team_name || "").trim() || null;
      const active = normalizeTextKey(user?.user_status) === "inactive" ? 0 : 1;

      let insertedId = null;
      try {
        const [result] = await connection.query(
          `INSERT INTO q360_employees
            (full_name, email, position_title, department, active)
          VALUES (?, ?, ?, ?, ?)`,
          [fullName, email, roleName, teamName, active]
        );
        insertedId = Number(result.insertId);
      } catch (error) {
        if (error?.code !== "ER_DUP_ENTRY") throw error;
        if (email) {
          const [rowsByEmail] = await connection.query(
            "SELECT id FROM q360_employees WHERE email = ? LIMIT 1",
            [email]
          );
          if (rowsByEmail.length) insertedId = Number(rowsByEmail[0].id);
        }
        if (!insertedId) {
          const [rowsByName] = await connection.query(
            "SELECT id FROM q360_employees WHERE full_name = ? LIMIT 1",
            [fullName]
          );
          if (rowsByName.length) insertedId = Number(rowsByName[0].id);
        }
      }

      if (!insertedId) return null;
      const emailKey = normalizeTextKey(user?.email);
      const nameKey = normalizeTextKey(user?.full_name);
      if (emailKey) employeeIdByEmail.set(emailKey, insertedId);
      if (nameKey) employeeIdByName.set(nameKey, insertedId);
      return insertedId;
    };

    let generatedEvaluations = 0;
    let skippedExisting = 0;
    let skippedMissingRelations = 0;
    let skippedWithoutEvaluators = 0;

    for (const evaluatedUser of usersForCycle) {
      const evaluatedEmployeeId = await ensureQ360EmployeeId(evaluatedUser);
      if (!evaluatedEmployeeId) {
        skippedMissingRelations += 1;
        continue;
      }

      const evaluators = [];
      if (includeSelf) {
        evaluators.push({ relationship: "self", user: evaluatedUser });
      }
      if (includeManager && toNumber(evaluatedUser.manager_id)) {
        const managerUser = usersById.get(toNumber(evaluatedUser.manager_id));
        if (managerUser) evaluators.push({ relationship: "manager", user: managerUser });
      }
      if (includePeers && toNumber(evaluatedUser.manager_id)) {
        const peers = (peersByManagerId.get(toNumber(evaluatedUser.manager_id)) || []).filter(
          (peer) => Number(peer.id) !== Number(evaluatedUser.id)
        );
        peers.forEach((peer) => evaluators.push({ relationship: "peer", user: peer }));
      }
      if (includeSubordinates) {
        const subordinates = subordinatesByManagerId.get(Number(evaluatedUser.id)) || [];
        subordinates.forEach((subordinate) =>
          evaluators.push({ relationship: "subordinate", user: subordinate })
        );
      }

      if (!evaluators.length) {
        skippedWithoutEvaluators += 1;
        continue;
      }

      for (const candidate of evaluators) {
        const evaluatorEmployeeId = await ensureQ360EmployeeId(candidate.user);
        const evaluatorName = String(candidate.user?.full_name || "").trim() || "Evaluador";
        const existingKey = [
          Number(evaluatedEmployeeId) || 0,
          Number(evaluatorEmployeeId) || 0,
          normalizeTextKey(evaluatorName),
          candidate.relationship
        ].join("|");

        if (existingKeys.has(existingKey)) {
          skippedExisting += 1;
          continue;
        }

        const [result] = await connection.query(
          `INSERT INTO q360_evaluations
            (evaluated_employee_id, evaluator_employee_id, evaluator_name, evaluator_relationship, period_label, overall_comment)
          VALUES (?, ?, ?, ?, ?, ?)`,
          [
            evaluatedEmployeeId,
            evaluatorEmployeeId,
            evaluatorName,
            candidate.relationship,
            periodLabel,
            null
          ]
        );

        generatedEvaluations += 1;
        existingKeys.add(existingKey);
      }
    }

    await connection.commit();
    return res.json({
      period_label: periodLabel,
      generated_evaluations: generatedEvaluations,
      generated_items: 0,
      skipped_existing: skippedExisting,
      skipped_missing_relations: skippedMissingRelations,
      skipped_without_evaluators: skippedWithoutEvaluators,
      skipped_missing_competencies: 0,
      sync: syncResult
    });
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({
      message: "No se pudieron generar evaluaciones automaticamente.",
      detail: error?.message || String(error)
    });
  } finally {
    connection.release();
  }
});

router.get("/employees", async (_req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        e.id,
        e.full_name,
        e.email,
        e.position_title,
        e.department,
        e.active,
        e.created_at,
        COUNT(DISTINCT v.id) AS evaluations_count,
        ROUND(AVG(i.score), 2) AS average_score
      FROM q360_employees e
      LEFT JOIN q360_evaluations v ON v.evaluated_employee_id = e.id
      LEFT JOIN q360_evaluation_items i ON i.evaluation_id = v.id
      GROUP BY e.id
      ORDER BY e.full_name ASC`
    );
    return res.json({ employees: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar los colaboradores." });
  }
});

router.post("/employees", async (req, res) => {
  try {
    const { full_name, email, position_title, department, active } = req.body || {};
    if (!full_name) {
      return res.status(400).json({ message: "El nombre es obligatorio." });
    }

    const [result] = await db.query(
      `INSERT INTO q360_employees
        (full_name, email, position_title, department, active)
      VALUES (?, ?, ?, ?, ?)`,
      [
        String(full_name).trim(),
        email ? String(email).trim() : null,
        position_title ? String(position_title).trim() : null,
        department ? String(department).trim() : null,
        active === false ? 0 : 1
      ]
    );

    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Ese correo ya existe." });
    }
    return res.status(500).json({ message: "No se pudo crear el colaborador." });
  }
});

router.get("/competencies", async (_req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        c.id,
        c.name,
        c.skill_type,
        c.description,
        c.target_score,
        c.active,
        ROUND(AVG(i.score), 2) AS average_score
      FROM q360_competencies c
      LEFT JOIN q360_evaluation_items i ON i.competency_id = c.id
      GROUP BY c.id
      ORDER BY c.skill_type ASC, c.name ASC`
    );
    return res.json({ competencies: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar las competencias." });
  }
});

router.get("/questions", async (req, res) => {
  try {
    const onlyActive = String(req.query.active_only || "").trim() === "1";
    const skillType = String(req.query.skill_type || "").trim().toLowerCase();
    const whereParts = [];
    const params = [];

    if (onlyActive) {
      whereParts.push("q.active = 1");
    }
    if (skillType && SKILL_TYPES.includes(skillType)) {
      whereParts.push("c.skill_type = ?");
      params.push(skillType);
    }

    const where = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    const [rows] = await db.query(
      `SELECT
        q.id,
        q.competency_id,
        q.prompt,
        q.active,
        q.sort_order,
        q.created_at,
        q.updated_at,
        c.name AS competency_name,
        c.skill_type
      FROM q360_questions q
      INNER JOIN q360_competencies c ON c.id = q.competency_id
      ${where}
      ORDER BY q.id ASC`,
      params
    );

    return res.json({ questions: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar las preguntas." });
  }
});

router.post("/questions", async (req, res) => {
  try {
    const competencyId = toNumber(req.body?.competency_id);
    const prompt = String(req.body?.prompt || "").trim();
    const active = req.body?.active === false ? 0 : 1;
    if (!competencyId || !prompt) {
      return res.status(400).json({ message: "La pregunta y la competencia son obligatorias." });
    }

    const [result] = await db.query(
      `INSERT INTO q360_questions
        (competency_id, prompt, active, sort_order)
      VALUES (?, ?, ?, ?)`,
      [competencyId, prompt, active, 0]
    );

    return res.status(201).json({ id: result.insertId });
  } catch {
    return res.status(500).json({ message: "No se pudo crear la pregunta." });
  }
});

router.patch("/questions/:id", async (req, res) => {
  try {
    const questionId = toNumber(req.params.id);
    const competencyId = toNumber(req.body?.competency_id);
    const prompt = String(req.body?.prompt || "").trim();
    const active = req.body?.active === false ? 0 : 1;
    if (!questionId || !competencyId || !prompt) {
      return res.status(400).json({ message: "Datos de pregunta invalidos." });
    }

    const [result] = await db.query(
      `UPDATE q360_questions
       SET competency_id = ?, prompt = ?, active = ?
       WHERE id = ?`,
      [competencyId, prompt, active, questionId]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "Pregunta no encontrada." });
    }

    return res.json({ id: questionId });
  } catch {
    return res.status(500).json({ message: "No se pudo actualizar la pregunta." });
  }
});

router.delete("/questions/:id", async (req, res) => {
  try {
    const questionId = toNumber(req.params.id);
    if (!questionId) {
      return res.status(400).json({ message: "Pregunta invalida." });
    }

    const [result] = await db.query("DELETE FROM q360_questions WHERE id = ?", [questionId]);
    if (!result.affectedRows) {
      return res.status(404).json({ message: "Pregunta no encontrada." });
    }

    return res.json({ deleted: 1 });
  } catch {
    return res.status(500).json({ message: "No se pudo eliminar la pregunta." });
  }
});

router.post("/competencies", async (req, res) => {
  try {
    const { name, skill_type, description, target_score, active } = req.body || {};
    if (!name || !SKILL_TYPES.includes(skill_type)) {
      return res.status(400).json({ message: "Datos de competencia no válidos." });
    }

    const [result] = await db.query(
      `INSERT INTO q360_competencies
        (name, skill_type, description, target_score, active)
      VALUES (?, ?, ?, ?, ?)`,
      [
        String(name).trim(),
        skill_type,
        description ? String(description).trim() : null,
        toNumber(target_score) || 4,
        active === false ? 0 : 1
      ]
    );

    return res.status(201).json({ id: result.insertId });
  } catch {
    return res.status(500).json({ message: "No se pudo crear la competencia." });
  }
});

router.get("/evaluations", async (req, res) => {
  try {
    const scope = await getEvaluationAccessScope(req);
    if (!scope.authUser) {
      return res.status(401).json({ message: "No autenticado." });
    }

    const employeeId = toNumber(req.query.employee_id);
    const params = [];
    const whereParts = [];
    if (employeeId) {
      whereParts.push("e.evaluated_employee_id = ?");
      params.push(employeeId);
    }
    if (!scope.canViewAll) {
      if (scope.evaluatorEmployeeId) {
        whereParts.push("(e.evaluator_employee_id = ? OR LOWER(e.evaluator_name) = LOWER(?))");
        params.push(scope.evaluatorEmployeeId, scope.authUser.full_name || "");
      } else {
        whereParts.push("LOWER(e.evaluator_name) = LOWER(?)");
        params.push(scope.authUser.full_name || "");
      }
    }
    const where = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    const [rows] = await db.query(
      `SELECT
        e.id,
        e.evaluated_employee_id,
        e.evaluator_employee_id,
        e.period_label,
        e.evaluator_name,
        e.evaluator_relationship,
        e.overall_comment,
        e.created_at,
        evaluated.full_name AS evaluated_employee_name,
        evaluator.full_name AS evaluator_employee_name,
        ROUND(AVG(i.score), 2) AS average_score,
        COUNT(i.id) AS items_count
      FROM q360_evaluations e
      INNER JOIN q360_employees evaluated ON evaluated.id = e.evaluated_employee_id
      LEFT JOIN q360_employees evaluator ON evaluator.id = e.evaluator_employee_id
      LEFT JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      ${where}
      GROUP BY e.id
      ORDER BY e.created_at DESC`,
      params
    );

    return res.json({ evaluations: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar las evaluaciones." });
  }
});

router.get("/evaluations/:id", async (req, res) => {
  try {
    const evaluationId = toNumber(req.params.id);
    if (!evaluationId) {
      return res.status(400).json({ message: "Evaluacion invalida." });
    }

    const access = await ensureEvaluationAccess(req, evaluationId);
    if (access.status !== 200) {
      return res.status(access.status).json(access.payload);
    }

    const [evaluationRows] = await db.query(
      `SELECT
        e.id,
        e.evaluated_employee_id,
        e.evaluator_employee_id,
        e.evaluator_name,
        e.evaluator_relationship,
        e.period_label,
        e.overall_comment,
        e.created_at,
        evaluated.full_name AS evaluated_employee_name,
        evaluator.full_name AS evaluator_employee_name
      FROM q360_evaluations e
      INNER JOIN q360_employees evaluated ON evaluated.id = e.evaluated_employee_id
      LEFT JOIN q360_employees evaluator ON evaluator.id = e.evaluator_employee_id
      WHERE e.id = ?
      LIMIT 1`,
      [evaluationId]
    );

    if (!evaluationRows.length) {
      return res.status(404).json({ message: "Evaluacion no encontrada." });
    }

    const [itemRows] = await db.query(
      `SELECT
        i.id,
        i.competency_id,
        i.question_id,
        i.score,
        i.comment,
        c.name AS competency_name,
        q.prompt AS question_prompt
      FROM q360_evaluation_items i
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      LEFT JOIN q360_questions q ON q.id = i.question_id
      WHERE i.evaluation_id = ?
      ORDER BY i.id ASC`,
      [evaluationId]
    );

    return res.json({
      evaluation: evaluationRows[0],
      items: itemRows
    });
  } catch {
    return res.status(500).json({ message: "No se pudo cargar la evaluacion." });
  }
});

router.post("/evaluations", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return res.status(401).json({ message: "No autenticado." });
    }
    if (!userHasPermission(authUser, "evaluaciones.insertar") && !userHasPermission(authUser, "evaluaciones.ver_todas")) {
      return res.status(403).json({ message: "Sin permisos para insertar evaluaciones." });
    }

    const {
      evaluated_employee_id,
      evaluator_employee_id,
      evaluator_name,
      evaluator_relationship,
      period_label,
      overall_comment,
      items
    } = req.body || {};

    if (
      !toNumber(evaluated_employee_id) ||
      !evaluator_name ||
      !RELATIONSHIPS.includes(evaluator_relationship) ||
      !period_label ||
      !Array.isArray(items) ||
      !items.length
    ) {
      return res.status(400).json({ message: "La evaluación no contiene datos válidos." });
    }

    const normalizedItems = items
      .map((item) => ({
        competency_id: toNumber(item.competency_id),
        question_id: toNumber(item.question_id),
        score: toNumber(item.score),
        comment: item.comment ? String(item.comment).trim() : null
      }))
      .filter((item) => item.competency_id && item.score && item.score >= 1 && item.score <= 5);

    if (!normalizedItems.length) {
      return res.status(400).json({ message: "Debes calificar al menos una competencia." });
    }

    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO q360_evaluations
        (evaluated_employee_id, evaluator_employee_id, evaluator_name, evaluator_relationship, period_label, overall_comment)
      VALUES (?, ?, ?, ?, ?, ?)`,
      [
        toNumber(evaluated_employee_id),
        toNumber(evaluator_employee_id),
        String(evaluator_name).trim(),
        evaluator_relationship,
        String(period_label).trim(),
        overall_comment ? String(overall_comment).trim() : null
      ]
    );

    for (const item of normalizedItems) {
      await connection.query(
        `INSERT INTO q360_evaluation_items
          (evaluation_id, competency_id, question_id, score, comment)
        VALUES (?, ?, ?, ?, ?)`,
        [result.insertId, item.competency_id, item.question_id, item.score, item.comment]
      );
    }

    await connection.commit();
    return res.status(201).json({ id: result.insertId });
  } catch {
    await connection.rollback();
    return res.status(500).json({ message: "No se pudo guardar la evaluación." });
  } finally {
    connection.release();
  }
});

router.patch("/evaluations/:id", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const evaluationId = toNumber(req.params.id);
    if (!evaluationId) {
      return res.status(400).json({ message: "Evaluacion invalida." });
    }

    const access = await ensureEvaluationAccess(req, evaluationId, { allowEdit: true });
    if (access.status !== 200) {
      return res.status(access.status).json(access.payload);
    }

    const {
      evaluated_employee_id,
      evaluator_employee_id,
      evaluator_name,
      evaluator_relationship,
      period_label,
      overall_comment,
      items
    } = req.body || {};

    if (
      !toNumber(evaluated_employee_id) ||
      !evaluator_name ||
      !RELATIONSHIPS.includes(evaluator_relationship) ||
      !period_label ||
      !Array.isArray(items) ||
      !items.length
    ) {
      return res.status(400).json({ message: "La evaluacion no contiene datos validos." });
    }

    const normalizedItems = items
      .map((item) => ({
        competency_id: toNumber(item.competency_id),
        question_id: toNumber(item.question_id),
        score: toNumber(item.score),
        comment: item.comment ? String(item.comment).trim() : null
      }))
      .filter((item) => item.competency_id && item.score && item.score >= 1 && item.score <= 5);

    if (!normalizedItems.length) {
      return res.status(400).json({ message: "Debes calificar al menos una competencia." });
    }

    await connection.beginTransaction();

    const [existingRows] = await connection.query(
      "SELECT id FROM q360_evaluations WHERE id = ? LIMIT 1",
      [evaluationId]
    );

    if (!existingRows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Evaluacion no encontrada." });
    }

    await connection.query(
      `UPDATE q360_evaluations
      SET
        evaluated_employee_id = ?,
        evaluator_employee_id = ?,
        evaluator_name = ?,
        evaluator_relationship = ?,
        period_label = ?,
        overall_comment = ?
      WHERE id = ?`,
      [
        toNumber(evaluated_employee_id),
        toNumber(evaluator_employee_id),
        String(evaluator_name).trim(),
        evaluator_relationship,
        String(period_label).trim(),
        overall_comment ? String(overall_comment).trim() : null,
        evaluationId
      ]
    );

    await connection.query("DELETE FROM q360_evaluation_items WHERE evaluation_id = ?", [evaluationId]);

    for (const item of normalizedItems) {
      await connection.query(
        `INSERT INTO q360_evaluation_items
          (evaluation_id, competency_id, question_id, score, comment)
        VALUES (?, ?, ?, ?, ?)`,
        [evaluationId, item.competency_id, item.question_id, item.score, item.comment]
      );
    }

    await connection.commit();
    return res.json({ id: evaluationId });
  } catch {
    await connection.rollback();
    return res.status(500).json({ message: "No se pudo actualizar la evaluacion." });
  } finally {
    connection.release();
  }
});

router.delete("/evaluations/:id", async (req, res) => {
  try {
    const evaluationId = toNumber(req.params.id);
    if (!evaluationId) {
      return res.status(400).json({ message: "Evaluacion invalida." });
    }

    const scope = await getEvaluationAccessScope(req);
    if (!scope.authUser) {
      return res.status(401).json({ message: "No autenticado." });
    }
    if (!scope.canViewAll && !userHasPermission(scope.authUser, "evaluaciones.editar")) {
      return res.status(403).json({ message: "Sin permisos para eliminar evaluaciones." });
    }

    const access = await ensureEvaluationAccess(req, evaluationId, {
      allowEdit: scope.canViewAll
    });
    if (access.status !== 200) {
      return res.status(access.status).json(access.payload);
    }

    const [result] = await db.query("DELETE FROM q360_evaluations WHERE id = ?", [evaluationId]);
    if (!result.affectedRows) {
      return res.status(404).json({ message: "Evaluacion no encontrada." });
    }

    return res.json({ deleted: 1 });
  } catch {
    return res.status(500).json({ message: "No se pudo eliminar la evaluacion." });
  }
});

router.get("/dashboard", async (req, res) => {
  try {
    const filter = parseEmployeeFilter(req);

    const totalEvaluationsClause = filter.clause
      ? `WHERE evaluated_employee_id = ?`
      : "";

    const [overviewRows] = await db.query(
      `SELECT
        (SELECT COUNT(*) FROM q360_employees WHERE active = 1) AS total_employees,
        (SELECT COUNT(*) FROM q360_evaluations ${totalEvaluationsClause}) AS total_evaluations,
        ROUND(AVG(i.score), 2) AS overall_score,
        ROUND(AVG(CASE WHEN c.skill_type = 'soft' THEN i.score END), 2) AS soft_score,
        ROUND(AVG(CASE WHEN c.skill_type = 'hard' THEN i.score END), 2) AS hard_score
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      ${filter.clause}`,
      filter.params.length ? [...filter.params, ...filter.params] : []
    );

    const [relationshipRows] = await db.query(
      `SELECT
        e.evaluator_relationship,
        ROUND(AVG(i.score), 2) AS average_score,
        COUNT(DISTINCT e.id) AS evaluations_count
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      ${filter.clause}
      GROUP BY e.evaluator_relationship
      ORDER BY average_score DESC`,
      filter.params
    );

    const [gapRows] = await db.query(
      `SELECT
        c.id,
        c.name,
        c.skill_type,
        c.target_score,
        ROUND(AVG(i.score), 2) AS average_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 2) AS self_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship <> 'self' THEN i.score END), 2) AS external_score,
        ROUND(
          ABS(
            IFNULL(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 0) -
            IFNULL(AVG(CASE WHEN e.evaluator_relationship <> 'self' THEN i.score END), 0)
          ),
          2
        ) AS perception_gap
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      ${filter.clause}
      GROUP BY c.id
      ORDER BY perception_gap DESC, average_score ASC
      LIMIT 6`,
      filter.params
    );

    const [weaknessRows] = await db.query(
      `SELECT
        c.id,
        c.name,
        c.skill_type,
        c.target_score,
        ROUND(AVG(i.score), 2) AS average_score,
        ROUND(c.target_score - AVG(i.score), 2) AS gap_to_target
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      ${filter.clause}
      GROUP BY c.id
      ORDER BY average_score ASC, c.name ASC
      LIMIT 6`,
      filter.params
    );

    const [capaRows] = await db.query(
      `SELECT
        status,
        COUNT(*) AS total
      FROM q360_capa_plans
      GROUP BY status`
    );

    const [recentRows] = await db.query(
      `SELECT
        e.id,
        evaluated.full_name AS evaluated_employee_name,
        e.evaluator_name,
        e.evaluator_relationship,
        e.period_label,
        e.created_at,
        ROUND(AVG(i.score), 2) AS average_score
      FROM q360_evaluations e
      INNER JOIN q360_employees evaluated ON evaluated.id = e.evaluated_employee_id
      LEFT JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      ${filter.clause}
      GROUP BY e.id
      ORDER BY e.created_at DESC
      LIMIT 8`,
      filter.params
    );

    return res.json({
      overview: overviewRows[0] || {},
      relationships: relationshipRows,
      perception_gaps: gapRows,
      lowest_competencies: weaknessRows,
      capa_status: capaRows,
      recent_evaluations: recentRows
    });
  } catch {
    return res.status(500).json({ message: "No se pudo construir el dashboard." });
  }
});

router.get("/employees/:id/report", async (req, res) => {
  try {
    const employeeId = toNumber(req.params.id);
    if (!employeeId) {
      return res.status(400).json({ message: "Colaborador inválido." });
    }

    const [employeeRows] = await db.query(
      `SELECT id, full_name, email, position_title, department, active
      FROM q360_employees
      WHERE id = ?
      LIMIT 1`,
      [employeeId]
    );

    if (!employeeRows.length) {
      return res.status(404).json({ message: "Colaborador no encontrado." });
    }

    const [summaryRows] = await db.query(
      `SELECT
        COUNT(DISTINCT e.id) AS evaluations_count,
        ROUND(AVG(i.score), 2) AS average_score,
        ROUND(AVG(CASE WHEN c.skill_type = 'soft' THEN i.score END), 2) AS soft_score,
        ROUND(AVG(CASE WHEN c.skill_type = 'hard' THEN i.score END), 2) AS hard_score
      FROM q360_evaluations e
      LEFT JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      LEFT JOIN q360_competencies c ON c.id = i.competency_id
      WHERE e.evaluated_employee_id = ?`,
      [employeeId]
    );

    const [competencyRows] = await db.query(
      `SELECT
        c.id,
        c.name,
        c.skill_type,
        c.target_score,
        ROUND(AVG(i.score), 2) AS average_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 2) AS self_score,
        ROUND(AVG(CASE WHEN e.evaluator_relationship <> 'self' THEN i.score END), 2) AS external_score
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      WHERE e.evaluated_employee_id = ?
      GROUP BY c.id
      ORDER BY average_score ASC, c.name ASC`,
      [employeeId]
    );

    const [planRows] = await db.query(
      `SELECT
        p.id,
        p.title,
        p.action_type,
        p.gap_score,
        p.owner_name,
        p.due_date,
        p.status,
        c.name AS competency_name
      FROM q360_capa_plans p
      LEFT JOIN q360_competencies c ON c.id = p.competency_id
      WHERE p.employee_id = ?
      ORDER BY p.created_at DESC`,
      [employeeId]
    );

    return res.json({
      employee: employeeRows[0],
      summary: summaryRows[0] || {},
      competencies: competencyRows,
      plans: planRows
    });
  } catch {
    return res.status(500).json({ message: "No se pudo construir el reporte del colaborador." });
  }
});

router.get("/capa-plans", async (req, res) => {
  try {
    const employeeId = toNumber(req.query.employee_id);
    const where = employeeId ? "WHERE p.employee_id = ?" : "";
    const params = employeeId ? [employeeId] : [];

    const [rows] = await db.query(
      `SELECT
        p.id,
        p.title,
        p.action_type,
        p.gap_score,
        p.root_cause,
        p.action_steps,
        p.owner_name,
        p.due_date,
        p.status,
        p.created_at,
        employee.full_name AS employee_name,
        c.name AS competency_name
      FROM q360_capa_plans p
      INNER JOIN q360_employees employee ON employee.id = p.employee_id
      LEFT JOIN q360_competencies c ON c.id = p.competency_id
      ${where}
      ORDER BY p.created_at DESC`,
      params
    );

    return res.json({ plans: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar los planes CAPA." });
  }
});

router.post("/capa-plans", async (req, res) => {
  try {
    const {
      employee_id,
      competency_id,
      title,
      action_type,
      gap_score,
      root_cause,
      action_steps,
      owner_name,
      due_date,
      status
    } = req.body || {};

    if (!toNumber(employee_id) || !title || !ACTION_TYPES.includes(action_type)) {
      return res.status(400).json({ message: "Datos del plan CAPA no válidos." });
    }

    const [result] = await db.query(
      `INSERT INTO q360_capa_plans
        (employee_id, competency_id, title, action_type, gap_score, root_cause, action_steps, owner_name, due_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        toNumber(employee_id),
        toNumber(competency_id),
        String(title).trim(),
        action_type,
        toNumber(gap_score),
        root_cause ? String(root_cause).trim() : null,
        action_steps ? String(action_steps).trim() : null,
        owner_name ? String(owner_name).trim() : null,
        due_date || null,
        PLAN_STATUSES.includes(status) ? status : "open"
      ]
    );

    return res.status(201).json({ id: result.insertId });
  } catch {
    return res.status(500).json({ message: "No se pudo crear el plan CAPA." });
  }
});

router.post("/capa-plans/suggest", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const employeeId = toNumber(req.body?.employee_id);
    if (!employeeId) {
      return res.status(400).json({ message: "Colaborador inválido." });
    }

    const [employeeRows] = await connection.query(
      "SELECT id, full_name FROM q360_employees WHERE id = ? LIMIT 1",
      [employeeId]
    );
    if (!employeeRows.length) {
      return res.status(404).json({ message: "Colaborador no encontrado." });
    }

    const [gapRows] = await connection.query(
      `SELECT
        c.id AS competency_id,
        c.name,
        c.target_score,
        ROUND(AVG(i.score), 2) AS average_score,
        ROUND(
          ABS(
            IFNULL(AVG(CASE WHEN e.evaluator_relationship = 'self' THEN i.score END), 0) -
            IFNULL(AVG(CASE WHEN e.evaluator_relationship <> 'self' THEN i.score END), 0)
          ),
          2
        ) AS perception_gap
      FROM q360_evaluations e
      INNER JOIN q360_evaluation_items i ON i.evaluation_id = e.id
      INNER JOIN q360_competencies c ON c.id = i.competency_id
      WHERE e.evaluated_employee_id = ?
      GROUP BY c.id
      HAVING average_score IS NOT NULL`,
      [employeeId]
    );

    const suggestions = gapRows
      .map((row) => {
        const targetGap = Number((row.target_score - row.average_score).toFixed(2));
        const perceptionGap = Number(row.perception_gap || 0);
        if (targetGap >= 0.75) {
          return {
            competency_id: row.competency_id,
            title: `Acción correctiva para ${row.name}`,
            action_type: "corrective",
            gap_score: targetGap,
            root_cause: "Resultado por debajo de la meta definida para la competencia.",
            action_steps:
              "Programar coaching, seguimiento quincenal y reevaluación del indicador.",
            owner_name: employeeRows[0].full_name
          };
        }
        if (perceptionGap >= 1) {
          return {
            competency_id: row.competency_id,
            title: `Acción preventiva para alinear percepción en ${row.name}`,
            action_type: "preventive",
            gap_score: perceptionGap,
            root_cause: "Brecha relevante entre autoevaluación y evaluación externa.",
            action_steps:
              "Realizar sesión de retroalimentación, calibración de expectativas y seguimiento mensual.",
            owner_name: employeeRows[0].full_name
          };
        }
        return null;
      })
      .filter(Boolean);

    if (!suggestions.length) {
      return res.json({ created: 0, plans: [] });
    }

    await connection.beginTransaction();
    const created = [];

    for (const plan of suggestions) {
      const [existingRows] = await connection.query(
        `SELECT id
        FROM q360_capa_plans
        WHERE employee_id = ?
          AND competency_id = ?
          AND title = ?
          AND status IN ('open', 'in_progress')
        LIMIT 1`,
        [employeeId, plan.competency_id, plan.title]
      );

      if (existingRows.length) continue;

      const [result] = await connection.query(
        `INSERT INTO q360_capa_plans
          (employee_id, competency_id, title, action_type, gap_score, root_cause, action_steps, owner_name, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
        [
          employeeId,
          plan.competency_id,
          plan.title,
          plan.action_type,
          plan.gap_score,
          plan.root_cause,
          plan.action_steps,
          plan.owner_name
        ]
      );

      created.push({ id: result.insertId, ...plan, employee_id: employeeId });
    }

    await connection.commit();
    return res.json({ created: created.length, plans: created });
  } catch {
    await connection.rollback();
    return res.status(500).json({ message: "No se pudieron generar sugerencias CAPA." });
  } finally {
    connection.release();
  }
});

export default router;
