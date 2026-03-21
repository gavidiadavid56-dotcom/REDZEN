import { Router } from "express";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";
import { requireAnyPermission, requirePermission } from "../utils/auth.js";

const router = Router();

const ALLOWED_TYPES = new Set(["Blanda", "Dura"]);
const ALLOWED_STATUSES = new Set(["Activo", "Inactivo"]);

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizePayload = (body = {}) => ({
  code: String(body.code || "").trim(),
  name: String(body.name || "").trim(),
  description: String(body.description || "").trim(),
  type: String(body.type || "").trim(),
  weight: toNumber(body.weight),
  status: String(body.status || "").trim(),
  created_on: String(body.createdAt || "").trim(),
  review_on: String(body.reviewAt || "").trim(),
  updated_on: String(body.updatedAt || "").trim(),
  evaluated_in: String(body.evaluatedIn || "").trim(),
  evaluations_count: toNumber(body.evaluationsCount)
});

const validatePayload = (payload) => {
  if (
    !payload.code ||
    !payload.name ||
    !payload.description ||
    !ALLOWED_TYPES.has(payload.type) ||
    payload.weight === null ||
    payload.weight < 0 ||
    !ALLOWED_STATUSES.has(payload.status) ||
    !payload.created_on ||
    !payload.review_on ||
    !payload.updated_on ||
    !payload.evaluated_in ||
    payload.evaluations_count === null ||
    payload.evaluations_count < 0
  ) {
    return "Completa todos los campos obligatorios de la competencia.";
  }

  return null;
};

const baseSelect = `
  SELECT
    id,
    code,
    name,
    description,
    type,
    weight,
    status,
    DATE_FORMAT(created_on, '%Y-%m-%d') AS createdAt,
    DATE_FORMAT(review_on, '%Y-%m-%d') AS reviewAt,
    DATE_FORMAT(updated_on, '%Y-%m-%d') AS updatedAt,
    evaluated_in AS evaluatedIn,
    evaluations_count AS evaluationsCount
  FROM competencies
`;

router.get("/", requireAnyPermission(["competencias.ver", "competencias.editar", "competencias.insertar"]), async (_req, res) => {
  try {
    const [rows] = await db.query(`${baseSelect} ORDER BY created_on DESC, id DESC`);
    return res.json({ competencies: rows });
  } catch {
    return res.status(500).json({ message: "No se pudieron cargar las competencias." });
  }
});

router.get("/:id", requireAnyPermission(["competencias.ver", "competencias.editar", "competencias.insertar"]), async (req, res) => {
  try {
    const competencyId = Number(req.params.id);
    const [rows] = await db.query(`${baseSelect} WHERE id = ? LIMIT 1`, [competencyId]);
    if (!rows.length) {
      return res.status(404).json({ message: "Competencia no encontrada." });
    }
    return res.json({ competency: rows[0] });
  } catch {
    return res.status(500).json({ message: "No se pudo cargar la competencia." });
  }
});

router.post("/", requirePermission("competencias.insertar"), async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const [result] = await db.query(
      `INSERT INTO competencies
        (code, name, description, type, weight, status, created_on, review_on, updated_on, evaluated_in, evaluations_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.code,
        payload.name,
        payload.description,
        payload.type,
        payload.weight,
        payload.status,
        payload.created_on,
        payload.review_on,
        payload.updated_on,
        payload.evaluated_in,
        payload.evaluations_count
      ]
    );

    await logAudit({
      req,
      action: "create",
      module: "competencies",
      detail: `Alta de competencia ${payload.code} - ${payload.name}`
    });

    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "La clave de la competencia ya existe." });
    }
    return res.status(500).json({ message: "No se pudo guardar la competencia." });
  }
});

router.patch("/:id", requirePermission("competencias.editar"), async (req, res) => {
  try {
    const competencyId = Number(req.params.id);
    const payload = normalizePayload(req.body);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const [result] = await db.query(
      `UPDATE competencies
      SET
        code = ?,
        name = ?,
        description = ?,
        type = ?,
        weight = ?,
        status = ?,
        created_on = ?,
        review_on = ?,
        updated_on = ?,
        evaluated_in = ?,
        evaluations_count = ?
      WHERE id = ?`,
      [
        payload.code,
        payload.name,
        payload.description,
        payload.type,
        payload.weight,
        payload.status,
        payload.created_on,
        payload.review_on,
        payload.updated_on,
        payload.evaluated_in,
        payload.evaluations_count,
        competencyId
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "Competencia no encontrada." });
    }

    await logAudit({
      req,
      action: "update",
      module: "competencies",
      detail: `Edicion de competencia ${payload.code} - ${payload.name}`
    });

    return res.json({ ok: true });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "La clave de la competencia ya existe." });
    }
    return res.status(500).json({ message: "No se pudo actualizar la competencia." });
  }
});

router.delete("/:id", requirePermission("competencias.editar"), async (req, res) => {
  try {
    const competencyId = Number(req.params.id);
    const [rows] = await db.query(
      "SELECT code, name FROM competencies WHERE id = ? LIMIT 1",
      [competencyId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Competencia no encontrada." });
    }

    await db.query("DELETE FROM competencies WHERE id = ?", [competencyId]);

    await logAudit({
      req,
      action: "delete",
      module: "competencies",
      detail: `Baja de competencia ${rows[0].code} - ${rows[0].name}`
    });

    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: "No se pudo eliminar la competencia." });
  }
});

export default router;
