import { Router } from "express";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";
import { requirePermission } from "../utils/auth.js";

const router = Router();

router.get("/", requirePermission("permisos.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        r.id,
        r.name,
        r.description,
        COUNT(rp.permission_id) AS permissions_count
      FROM roles r
      LEFT JOIN role_permissions rp ON rp.role_id = r.id
      GROUP BY r.id
      ORDER BY r.name ASC`
    );
    return res.json({ roles: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar roles." });
  }
});

router.get("/permissions", requirePermission("permisos.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, perm_key, description FROM permissions ORDER BY perm_key ASC"
    );
    return res.json({ permissions: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar permisos." });
  }
});

router.get("/:id", requirePermission("permisos.ver"), async (req, res) => {
  try {
    const roleId = Number(req.params.id);
    const [roles] = await db.query(
      "SELECT id, name, description FROM roles WHERE id = ? LIMIT 1",
      [roleId]
    );

    if (!roles.length) {
      return res.status(404).json({ message: "Rol no encontrado." });
    }

    const [permRows] = await db.query(
      "SELECT permission_id FROM role_permissions WHERE role_id = ?",
      [roleId]
    );
    const permissions = permRows.map((row) => row.permission_id);

    return res.json({ role: { ...roles[0], permissions } });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar el rol." });
  }
});

router.post("/", requirePermission("permisos.insertar"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { name, description, permissions } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Falta el nombre del rol." });
    }

    await connection.beginTransaction();

    const [result] = await connection.query(
      "INSERT INTO roles (name, description, is_system) VALUES (?, ?, ?)",
      [name, description || null, 0]
    );

    const roleId = result.insertId;
    const permIds = Array.isArray(permissions)
      ? permissions.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];

    if (permIds.length) {
      const values = permIds.map((permId) => [roleId, permId]);
      await connection.query(
        "INSERT INTO role_permissions (role_id, permission_id) VALUES ?",
        [values]
      );
    }

    await connection.commit();
    await logAudit({
      req,
      action: "create",
      module: "roles",
      detail: `Alta de rol ${name}`
    });
    return res.status(201).json({ id: roleId });
  } catch (error) {
    await connection.rollback();
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El rol ya existe." });
    }
    return res.status(500).json({ message: "Error al guardar el rol." });
  } finally {
    connection.release();
  }
});

router.patch("/:id", requirePermission("permisos.editar"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const roleId = Number(req.params.id);
    const { name, description, permissions } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Falta el nombre del rol." });
    }

    await connection.beginTransaction();
    await connection.query(
      "UPDATE roles SET name = ?, description = ? WHERE id = ?",
      [name, description || null, roleId]
    );

    await connection.query(
      "DELETE FROM role_permissions WHERE role_id = ?",
      [roleId]
    );

    const permIds = Array.isArray(permissions)
      ? permissions.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];

    if (permIds.length) {
      const values = permIds.map((permId) => [roleId, permId]);
      await connection.query(
        "INSERT INTO role_permissions (role_id, permission_id) VALUES ?",
        [values]
      );
    }

    await connection.commit();
    await logAudit({
      req,
      action: "update",
      module: "roles",
      detail: `Actualizacion de rol ${roleId}`
    });
    return res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El rol ya existe." });
    }
    return res.status(500).json({ message: "Error al actualizar el rol." });
  } finally {
    connection.release();
  }
});

export default router;
