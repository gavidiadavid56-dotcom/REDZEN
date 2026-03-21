import { Router } from "express";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";
import { requireAnyPermission, requirePermission } from "../utils/auth.js";

const router = Router();

const parseJson = (value, fallback) => {
  try {
    if (value === null || value === undefined || value === "") return fallback;
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const toDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
};

const normalizePayload = (body = {}) => ({
  id: Number(body.id) || null,
  code: String(body.code || "").trim().toUpperCase(),
  name: String(body.name || "").trim(),
  area: String(body.area || "").trim(),
  level: String(body.level || "").trim(),
  manager: String(body.manager || body.general?.reportsTo || "Sin definir").trim(),
  status: String(body.status || "").trim() || "Activo",
  version: String(body.version || "").trim() || "v1.0",
  teamSize: Math.max(0, Number(body.teamSize) || 0),
  updatedAt: toDateOnly(body.updatedAt) || toDateOnly(new Date()),
  general: body.general && typeof body.general === "object" ? body.general : {},
  responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
  competencies: Array.isArray(body.competencies) ? body.competencies : [],
  requirements: body.requirements && typeof body.requirements === "object" ? body.requirements : {},
  documents: Array.isArray(body.documents) ? body.documents : []
});

const validatePayload = (payload) => {
  if (!payload.code || !payload.name || !payload.area || !payload.level || !payload.status) {
    return "Completa los campos requeridos del puesto.";
  }
  if (!Number.isFinite(payload.teamSize) || payload.teamSize < 0) {
    return "La cantidad de personas a cargo no es valida.";
  }
  return null;
};

const mapRow = (row) => ({
  id: Number(row.id),
  code: String(row.code || ""),
  name: String(row.name || ""),
  area: String(row.area || ""),
  level: String(row.level || ""),
  manager: String(row.manager || ""),
  status: String(row.status || ""),
  version: String(row.version || ""),
  teamSize: Number(row.team_size || 0),
  updatedAt: String(row.updatedAt || ""),
  general: parseJson(row.general_json, {}),
  responsibilities: parseJson(row.responsibilities_json, []),
  competencies: parseJson(row.competencies_json, []),
  requirements: parseJson(row.requirements_json, {}),
  documents: parseJson(row.documents_json, [])
});

const baseSelect = `
  SELECT
    id,
    code,
    name,
    area,
    level,
    manager,
    status,
    version,
    team_size,
    DATE_FORMAT(updated_on, '%Y-%m-%d') AS updatedAt,
    general_json,
    responsibilities_json,
    competencies_json,
    requirements_json,
    documents_json
  FROM positions
`;

router.get("/", requireAnyPermission(["puestos.ver", "puestos.editar", "puestos.insertar"]), async (_req, res) => {
  try {
    const [rows] = await db.query(`${baseSelect} ORDER BY updated_on DESC, id DESC`);
    return res.json({ positions: rows.map(mapRow) });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar los puestos." });
  }
});

router.get("/:id", requireAnyPermission(["puestos.ver", "puestos.editar", "puestos.insertar"]), async (req, res) => {
  try {
    const positionId = Number(req.params.id);
    if (!Number.isFinite(positionId) || positionId <= 0) {
      return res.status(400).json({ message: "Puesto no valido." });
    }

    const [rows] = await db.query(`${baseSelect} WHERE id = ? LIMIT 1`, [positionId]);
    if (!rows.length) {
      return res.status(404).json({ message: "Puesto no encontrado." });
    }
    return res.json({ position: mapRow(rows[0]) });
  } catch {
    return res.status(500).json({ message: "No se pudo cargar el puesto." });
  }
});

router.post("/", requirePermission("puestos.insertar"), async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const [result] = await db.query(
      `INSERT INTO positions
        (code, name, area, level, manager, status, version, team_size, updated_on, general_json, responsibilities_json, competencies_json, requirements_json, documents_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.code,
        payload.name,
        payload.area,
        payload.level,
        payload.manager,
        payload.status,
        payload.version,
        payload.teamSize,
        payload.updatedAt,
        JSON.stringify(payload.general || {}),
        JSON.stringify(payload.responsibilities || []),
        JSON.stringify(payload.competencies || []),
        JSON.stringify(payload.requirements || {}),
        JSON.stringify(payload.documents || [])
      ]
    );

    await logAudit({
      req,
      action: "create",
      module: "positions",
      detail: `Alta de puesto ${payload.code} - ${payload.name}`
    });

    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "La clave del puesto ya existe." });
    }
    return res.status(500).json({ message: "No se pudo guardar el puesto." });
  }
});

router.patch("/:id", requirePermission("puestos.editar"), async (req, res) => {
  try {
    const positionId = Number(req.params.id);
    if (!Number.isFinite(positionId) || positionId <= 0) {
      return res.status(400).json({ message: "Puesto no valido." });
    }

    const payload = normalizePayload(req.body);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const [result] = await db.query(
      `UPDATE positions
      SET
        code = ?,
        name = ?,
        area = ?,
        level = ?,
        manager = ?,
        status = ?,
        version = ?,
        team_size = ?,
        updated_on = ?,
        general_json = ?,
        responsibilities_json = ?,
        competencies_json = ?,
        requirements_json = ?,
        documents_json = ?
      WHERE id = ?`,
      [
        payload.code,
        payload.name,
        payload.area,
        payload.level,
        payload.manager,
        payload.status,
        payload.version,
        payload.teamSize,
        payload.updatedAt,
        JSON.stringify(payload.general || {}),
        JSON.stringify(payload.responsibilities || []),
        JSON.stringify(payload.competencies || []),
        JSON.stringify(payload.requirements || {}),
        JSON.stringify(payload.documents || []),
        positionId
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "Puesto no encontrado." });
    }

    await logAudit({
      req,
      action: "update",
      module: "positions",
      detail: `Edicion de puesto ${payload.code} - ${payload.name}`
    });

    return res.json({ ok: true });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "La clave del puesto ya existe." });
    }
    return res.status(500).json({ message: "No se pudo actualizar el puesto." });
  }
});

router.delete("/:id", requirePermission("puestos.editar"), async (req, res) => {
  try {
    const positionId = Number(req.params.id);
    if (!Number.isFinite(positionId) || positionId <= 0) {
      return res.status(400).json({ message: "Puesto no valido." });
    }

    const [rows] = await db.query(
      "SELECT code, name FROM positions WHERE id = ? LIMIT 1",
      [positionId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Puesto no encontrado." });
    }

    await db.query("DELETE FROM positions WHERE id = ?", [positionId]);
    await logAudit({
      req,
      action: "delete",
      module: "positions",
      detail: `Baja de puesto ${rows[0].code} - ${rows[0].name}`
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: "No se pudo eliminar el puesto." });
  }
});

export default router;
