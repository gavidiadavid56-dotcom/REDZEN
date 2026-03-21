import { Router } from "express";
import { db } from "../db.js";

const router = Router();

async function nextProjectCode() {
  const [rows] = await db.query(
    "SELECT codigo FROM proyectos ORDER BY id DESC LIMIT 1"
  );
  const latest = rows[0]?.codigo || "";
  const match = String(latest).match(/(\d+)$/);
  const nextNumber = match ? Number(match[1]) + 1 : 1;
  return String(nextNumber).padStart(4, "0");
}

function normalizeText(value = "") {
  return value
    .toString()
    .toLowerCase()
    .replace(/[Ии]/g, "o")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s_-]/g, "")
    .trim();
}

function mapEstadoClave(input) {
  const key = normalizeText(input);
  const map = {
    "borrador": "BORRADOR",
    "en progreso": "EN_PROGRESO",
    "en riesgo": "EN_RIESGO",
    "retrasado": "RETRASADO",
    "en planeacion": "EN_PLANEACION",
    "planeacion": "EN_PLANEACION",
    "en cierre": "EN_CIERRE",
    "archivado": "ARCHIVADO",
    "por iniciar": "EN_PLANEACION",
    "en pausa": "EN_PLANEACION",
    "completado": "EN_CIERRE",
    "cancelado": "ARCHIVADO"
  };
  return map[key] || null;
}

function mapRol(input) {
  const key = normalizeText(input);
  if (key.includes("pmo")) return "PMO";
  if (key.includes("sponsor")) return "SPONSOR";
  if (key.includes("admin")) return "ADMIN";
  if (key.includes("pm")) return "PM";
  return "MIEMBRO";
}

async function resolveEstadoId(input) {
  const desiredClave = mapEstadoClave(input) || input;
  const [rows] = await db.query("SELECT id, nombre, clave FROM proyecto_estados");
  const match = rows.find(row => {
    const nombre = normalizeText(row.nombre);
    const clave = normalizeText(row.clave);
    const desired = normalizeText(desiredClave);
    return clave === desired || nombre === desired;
  });
  if (!match && normalizeText(desiredClave) === "borrador") {
    const fallback = rows.find(row => normalizeText(row.clave) === "en_planeacion");
    return fallback ? fallback.id : null;
  }
  return match ? match.id : null;
}

async function resolveFaseId(input) {
  const desired = normalizeText(input);
  const [rows] = await db.query("SELECT id, nombre FROM proyecto_fases");
  const match = rows.find(row => normalizeText(row.nombre).includes(desired));
  return match ? match.id : null;
}

async function resolveResponsableId(nombre, rol) {
  if (!nombre) return null;
  const [rows] = await db.query("SELECT id FROM usuarios WHERE nombre = ? LIMIT 1", [nombre]);
  if (rows.length) return rows[0].id;
  const [result] = await db.query(
    "INSERT INTO usuarios (nombre, rol) VALUES (?, ?)",
    [nombre, mapRol(rol)]
  );
  return result.insertId;
}

async function resolveSponsorIdByEmail(email) {
  if (!email) return null;
  const [rows] = await db.query("SELECT id FROM usuarios WHERE email = ? LIMIT 1", [email]);
  if (rows.length) return rows[0].id;
  const [result] = await db.query(
    "INSERT INTO usuarios (email, nombre, rol) VALUES (?, ?, ?)",
    [email, email, "SPONSOR"]
  );
  return result.insertId;
}

async function resolveSponsorId(value) {
  if (!value) return null;
  const raw = value.toString().trim();
  if (!raw) return null;
  if (raw.includes("@")) {
    return resolveSponsorIdByEmail(raw);
  }
  const [rows] = await db.query("SELECT id FROM usuarios WHERE nombre = ? LIMIT 1", [raw]);
  if (rows.length) return rows[0].id;
  const [result] = await db.query(
    "INSERT INTO usuarios (nombre, rol) VALUES (?, ?)",
    [raw, "SPONSOR"]
  );
  return result.insertId;
}

function normalizeTaskStatus(value = "") {
  const allowed = ["Pendiente", "En Proceso", "Bloqueada", "Hecha", "Cancelada"];
  const match = allowed.find(item => item.toLowerCase() === String(value).toLowerCase());
  return match || "Pendiente";
}

async function resolveProjectDbId(value) {
  const numeric = Number(value);
  if (!Number.isNaN(numeric)) return numeric;
  const [rows] = await db.query("SELECT id FROM proyectos WHERE codigo = ? LIMIT 1", [value]);
  return rows.length ? rows[0].id : null;
}

async function fetchProjects() {
  const [rows] = await db.query(
    `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.objetivos, p.prioridad, p.avance_pct,
            p.fecha_inicio, p.fecha_fin, p.presupuesto_base, p.costo_real,
            p.tipo, p.objetivo_general, p.inicio_aprobado,
            e.nombre AS estado_nombre, e.clave AS estado_clave, e.color_hex AS estado_color,
            f.nombre AS fase_nombre,
            u.nombre AS responsable_nombre, u.rol AS responsable_rol,
            s.nombre AS sponsor_nombre, s.email AS sponsor_email
     FROM proyectos p
     INNER JOIN proyecto_estados e ON p.estado_id = e.id
     INNER JOIN proyecto_fases f ON p.fase_id = f.id
     LEFT JOIN usuarios u ON p.responsable_id = u.id
     LEFT JOIN usuarios s ON p.sponsor_id = s.id
     WHERE p.activo = 1
     ORDER BY p.created_at DESC`
  );
  return rows;
}

async function fetchProjectById(projectId) {
  const [rows] = await db.query(
    `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.objetivos, p.prioridad, p.avance_pct,
            p.fecha_inicio, p.fecha_fin, p.presupuesto_base, p.costo_real,
            p.tipo, p.objetivo_general, p.inicio_aprobado,
            p.justificacion, p.alcance_preliminar, p.objetivos_especificos,
            p.stakeholders, p.restricciones, p.supuestos,
            e.nombre AS estado_nombre, e.clave AS estado_clave, e.color_hex AS estado_color,
            f.nombre AS fase_nombre,
            u.nombre AS responsable_nombre, u.rol AS responsable_rol,
            s.nombre AS sponsor_nombre, s.email AS sponsor_email
     FROM proyectos p
     INNER JOIN proyecto_estados e ON p.estado_id = e.id
     INNER JOIN proyecto_fases f ON p.fase_id = f.id
     LEFT JOIN usuarios u ON p.responsable_id = u.id
     LEFT JOIN usuarios s ON p.sponsor_id = s.id
     WHERE p.id = ?
     LIMIT 1`,
    [projectId]
  );
  return rows[0] || null;
}

// GET /api/projects
router.get("/", async (req, res) => {
  try {
    const rows = await fetchProjects();
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_LIST_PROJECTS", detail: e.message });
  }
});

// GET /api/projects/:id
router.get("/:id", async (req, res) => {
  try {
    const projectId = await resolveProjectDbId(req.params.id);
    if (!projectId) {
      return res.status(404).json({ error: "PROJECT_NOT_FOUND" });
    }
    const project = await fetchProjectById(projectId);
    res.json(project || {});
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_GET_PROJECT", detail: e.message });
  }
});

// POST /api/projects
router.post("/", async (req, res) => {
  try {
    const {
      id, codigo, name, nombre, status, phase,
      owner, role, progress, start, budget, cost, sponsor_email,
      type, tipo, goal, objetivo_general, sponsor
    } = req.body || {};
    const projectName = nombre || name;
    const projectCode = codigo || id || await nextProjectCode();
    const projectType = tipo || type || null;
    const projectGoal = objetivo_general || goal || null;

    if (!projectName) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Falta el nombre del proyecto." });
    }
    if (!projectType) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Falta el tipo de proyecto." });
    }
    if (!projectGoal) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Falta el objetivo general." });
    }

    const estadoId = await resolveEstadoId(status || "Borrador");
    const faseId = await resolveFaseId(phase || "Inicio");
    if (!estadoId || !faseId) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Estado o fase no valido." });
    }

    const responsableId = await resolveResponsableId(owner, role);
    const sponsorId = await resolveSponsorId(sponsor_email || sponsor);

    const [result] = await db.query(
      `INSERT INTO proyectos
       (codigo, nombre, tipo, objetivo_general, estado_id, fase_id, responsable_id, sponsor_id, fecha_inicio, avance_pct, presupuesto_base, costo_real, inicio_aprobado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        projectCode,
        projectName,
        projectType,
        projectGoal,
        estadoId,
        faseId,
        responsableId,
        sponsorId,
        start || null,
        Number(progress) || 0,
        budget === "" ? null : Number(budget) || 0,
        cost === "" ? null : Number(cost) || 0,
        0
      ]
    );

    await db.query(
      "INSERT INTO actas_constitucion (proyecto_id, titulo, contenido) VALUES (?, ?, ?)",
      [result.insertId, "Acta de Constitucion", ""]
    );
    await db.query(
      "INSERT INTO proyecto_estructura_base (proyecto_id, estructura_json) VALUES (?, ?)",
      [result.insertId, "{}"]
    );

    const [rows] = await db.query("SELECT * FROM proyectos WHERE id = ?", [result.insertId]);
    if (!rows.length) {
      return res.status(201).json({ ok: true });
    }

    const projects = await fetchProjects();
    const created = projects.find(item => item.id === rows[0].id) || rows[0];
    res.status(201).json(created);
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_CREATE_PROJECT", detail: e.message });
  }
});

// PATCH /api/projects/:id/definition
router.patch("/:id/definition", async (req, res) => {
  try {
    const projectId = await resolveProjectDbId(req.params.id);
    if (!projectId) {
      return res.status(404).json({ error: "PROJECT_NOT_FOUND" });
    }
    const {
      justification,
      scope,
      objectives_specific,
      stakeholders,
      constraints,
      assumptions,
      approve
    } = req.body || {};

    if (approve) {
      const required = [justification, scope, objectives_specific, stakeholders, constraints, assumptions];
      const valid = required.every(value => String(value || "").trim().length > 0);
      if (!valid) {
        return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Faltan campos obligatorios." });
      }
    }

    const fields = [
      "justificacion = ?",
      "alcance_preliminar = ?",
      "objetivos_especificos = ?",
      "stakeholders = ?",
      "restricciones = ?",
      "supuestos = ?"
    ];
    const values = [
      justification || null,
      scope || null,
      objectives_specific || null,
      stakeholders || null,
      constraints || null,
      assumptions || null
    ];

    if (approve) {
      const estadoId = await resolveEstadoId("En Planeacion");
      const faseId = await resolveFaseId("Planeacion");
      if (!estadoId || !faseId) {
        return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Estado o fase no valido." });
      }
      fields.push("estado_id = ?", "fase_id = ?", "inicio_aprobado = 1");
      values.push(estadoId, faseId);
    }

    values.push(projectId);
    await db.query(`UPDATE proyectos SET ${fields.join(", ")} WHERE id = ?`, values);

    if (approve) {
      await db.query(
        "UPDATE actas_constitucion SET bloqueada = 1 WHERE proyecto_id = ?",
        [projectId]
      );
    }

    const updated = await fetchProjectById(projectId);
    res.json(updated || {});
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_UPDATE_PROJECT", detail: e.message });
  }
});

// GET /api/projects/:id/tasks
router.get("/:id/tasks", async (req, res) => {
  try {
    const projectId = await resolveProjectDbId(req.params.id);
    if (!projectId) {
      return res.status(404).json({ error: "PROJECT_NOT_FOUND" });
    }
    const [rows] = await db.query(
      `SELECT id, titulo, estado, fecha_inicio, fecha_vencimiento, progreso_pct
       FROM tareas
       WHERE proyecto_id = ?
       ORDER BY created_at DESC`,
      [projectId]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_LIST_TASKS", detail: e.message });
  }
});

// POST /api/projects/:id/tasks
router.post("/:id/tasks", async (req, res) => {
  try {
    const projectId = await resolveProjectDbId(req.params.id);
    if (!projectId) {
      return res.status(404).json({ error: "PROJECT_NOT_FOUND" });
    }
    const { title, titulo, status, start, due, progress } = req.body || {};
    const taskTitle = titulo || title;
    if (!taskTitle) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Falta el titulo de la tarea." });
    }
    const estado = normalizeTaskStatus(status);
    const [result] = await db.query(
      `INSERT INTO tareas
       (proyecto_id, titulo, estado, fecha_inicio, fecha_vencimiento, progreso_pct)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [projectId, taskTitle, estado, start || null, due || null, Number(progress) || 0]
    );
    const [rows] = await db.query(
      "SELECT id, titulo, estado, fecha_inicio, fecha_vencimiento, progreso_pct FROM tareas WHERE id = ?",
      [result.insertId]
    );
    res.status(201).json(rows[0] || { ok: true });
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_CREATE_TASK", detail: e.message });
  }
});

// PATCH /api/projects/tasks/:taskId
router.patch("/tasks/:taskId", async (req, res) => {
  try {
    const taskId = Number(req.params.taskId);
    if (Number.isNaN(taskId)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Id de tarea invalido." });
    }
    const { status, progress, due } = req.body || {};
    const estado = status ? normalizeTaskStatus(status) : null;
    const progreso = progress === undefined || progress === null ? null : Number(progress);
    const fechaVencimiento = due || null;

    const fields = [];
    const values = [];
    if (estado) {
      fields.push("estado = ?");
      values.push(estado);
    }
    if (progreso !== null && !Number.isNaN(progreso)) {
      fields.push("progreso_pct = ?");
      values.push(progreso);
    }
    if (due !== undefined) {
      fields.push("fecha_vencimiento = ?");
      values.push(fechaVencimiento || null);
    }
    if (!fields.length) {
      return res.status(400).json({ error: "VALIDATION_ERROR", detail: "Sin cambios." });
    }
    values.push(taskId);
    await db.query(`UPDATE tareas SET ${fields.join(", ")} WHERE id = ?`, values);
    const [rows] = await db.query(
      "SELECT id, titulo, estado, fecha_inicio, fecha_vencimiento, progreso_pct FROM tareas WHERE id = ?",
      [taskId]
    );
    res.json(rows[0] || { ok: true });
  } catch (e) {
    res.status(500).json({ error: "DB_ERROR_UPDATE_TASK", detail: e.message });
  }
});

export default router;
