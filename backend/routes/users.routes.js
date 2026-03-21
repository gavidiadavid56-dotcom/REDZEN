import { Router } from "express";
import crypto from "crypto";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";
import { requirePermission } from "../utils/auth.js";

const router = Router();

const hashPassword = (password) =>
  crypto.createHash("sha256").update(password).digest("hex");

const MANAGER_COLUMN_CANDIDATES = [
  "manager_id",
  "direct_manager_id",
  "leader_id",
  "supervisor_id",
  "reports_to_user_id"
];

let cachedManagerColumnName;
let cachedUserReferences;

const ensureRoleId = async (executor, roleId, positionName) => {
  if (roleId) {
    return Number(roleId);
  }

  const normalizedName = String(positionName || "").trim();
  if (!normalizedName) return null;

  const [existing] = await executor.query(
    "SELECT id FROM roles WHERE name = ? LIMIT 1",
    [normalizedName]
  );
  if (existing.length) {
    return Number(existing[0].id);
  }

  try {
    const [result] = await executor.query(
      "INSERT INTO roles (name) VALUES (?)",
      [normalizedName]
    );
    return Number(result.insertId);
  } catch (error) {
    if (error?.code !== "ER_DUP_ENTRY") throw error;
    const [retry] = await executor.query(
      "SELECT id FROM roles WHERE name = ? LIMIT 1",
      [normalizedName]
    );
    return retry.length ? Number(retry[0].id) : null;
  }
};

const ensureTeamId = async (executor, teamId, areaName) => {
  if (teamId) {
    return Number(teamId);
  }

  const normalizedName = String(areaName || "").trim();
  if (!normalizedName) return null;

  const [existing] = await executor.query(
    "SELECT id FROM teams WHERE name = ? LIMIT 1",
    [normalizedName]
  );
  if (existing.length) {
    return Number(existing[0].id);
  }

  try {
    const [result] = await executor.query(
      "INSERT INTO teams (name, description) VALUES (?, ?)",
      [normalizedName, "Area creada desde catalogo de puestos"]
    );
    return Number(result.insertId);
  } catch (error) {
    if (error?.code !== "ER_DUP_ENTRY") throw error;
    const [retry] = await executor.query(
      "SELECT id FROM teams WHERE name = ? LIMIT 1",
      [normalizedName]
    );
    return retry.length ? Number(retry[0].id) : null;
  }
};

const getManagerColumnName = async () => {
  if (cachedManagerColumnName !== undefined) {
    return cachedManagerColumnName;
  }

  const [rows] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'`
  );

  const columnNames = rows.map((row) => row.COLUMN_NAME);
  cachedManagerColumnName = (
    MANAGER_COLUMN_CANDIDATES.find((columnName) =>
      columnNames.includes(columnName)
    ) || null
  );
  return cachedManagerColumnName;
};

const getUserReferences = async (connection) => {
  if (cachedUserReferences) {
    return cachedUserReferences;
  }

  const [rows] = await connection.query(
    `SELECT
      k.TABLE_NAME AS table_name,
      k.COLUMN_NAME AS column_name,
      c.IS_NULLABLE AS is_nullable
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    INNER JOIN INFORMATION_SCHEMA.COLUMNS c
      ON c.TABLE_SCHEMA = k.TABLE_SCHEMA
      AND c.TABLE_NAME = k.TABLE_NAME
      AND c.COLUMN_NAME = k.COLUMN_NAME
    WHERE k.TABLE_SCHEMA = DATABASE()
      AND k.REFERENCED_TABLE_NAME = 'users'
      AND k.REFERENCED_COLUMN_NAME = 'id'`
  );

  cachedUserReferences = rows.map((row) => ({
    tableName: row.table_name,
    columnName: row.column_name,
    isNullable: row.is_nullable === "YES"
  }));
  return cachedUserReferences;
};

router.post("/", requirePermission("organizacion.insertar"), async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      role_id,
      team_id,
      position_name,
      area_name,
      status,
      phone,
      manager_id
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    const passwordHash = hashPassword(String(password));
    const normalizedStatus = status || "active";
    const normalizedTeam = await ensureTeamId(db, team_id, area_name);
    const normalizedRole = await ensureRoleId(db, role_id, position_name);
    const managerColumn = await getManagerColumnName();
    const normalizedManager = manager_id ? Number(manager_id) : null;

    const userFields = [
      "full_name",
      "email",
      "password_hash",
      "phone",
      "status",
      "team_id"
    ];
    const userValues = [
      full_name,
      email,
      passwordHash,
      phone || null,
      normalizedStatus,
      normalizedTeam
    ];

    if (managerColumn) {
      userFields.push(managerColumn);
      userValues.push(normalizedManager);
    }

    const placeholders = userFields.map(() => "?").join(", ");
    const [result] = await db.query(
      `INSERT INTO users (${userFields.join(", ")}) VALUES (${placeholders})`,
      userValues
    );

    if (normalizedRole) {
      await db.query(
        "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
        [result.insertId, normalizedRole]
      );
    }

    await logAudit({
      req,
      action: "create",
      module: "users",
      detail: `Alta de usuario ${full_name}`
    });

    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El correo ya existe." });
    }
    return res.status(500).json({ message: "Error al guardar el usuario." });
  }
});

router.get("/roles", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name FROM roles ORDER BY name ASC"
    );
    return res.json({ roles: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar roles." });
  }
});

router.get("/teams", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        t.id,
        MAX(t.name) AS name,
        MAX(t.description) AS description,
        COUNT(u.id) AS members_count
      FROM teams t
      LEFT JOIN users u ON u.team_id = t.id
      GROUP BY t.id
      ORDER BY t.name ASC`
    );
    return res.json({ teams: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar equipos." });
  }
});

router.post("/teams", requirePermission("organizacion.insertar"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { name, description, user_ids } = req.body;
    if (!name) {
      return res.status(400).json({ message: "Falta el nombre del equipo." });
    }

    await connection.beginTransaction();

    const [result] = await connection.query(
      "INSERT INTO teams (name, description) VALUES (?, ?)",
      [name, description || null]
    );

    const teamId = result.insertId;
    const ids = Array.isArray(user_ids)
      ? user_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];

    if (ids.length) {
      await connection.query(
        "UPDATE users SET team_id = ? WHERE id IN (?)",
        [teamId, ids]
      );
    }

    await connection.commit();
    return res.status(201).json({ id: teamId });
  } catch (error) {
    await connection.rollback();
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El equipo ya existe." });
    }
    return res.status(500).json({ message: "Error al guardar el equipo." });
  } finally {
    connection.release();
  }
});

router.get("/teams/:id", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const teamId = Number(req.params.id);
    const [teams] = await db.query(
      "SELECT id, name, description FROM teams WHERE id = ? LIMIT 1",
      [teamId]
    );

    if (!teams.length) {
      return res.status(404).json({ message: "Equipo no encontrado." });
    }

    const [rows] = await db.query(
      "SELECT id FROM users WHERE team_id = ?",
      [teamId]
    );
    const userIds = rows.map((row) => row.id);

    return res.json({ team: { ...teams[0], user_ids: userIds } });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar el equipo." });
  }
});

router.patch("/teams/:id", requirePermission("organizacion.editar"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const teamId = Number(req.params.id);
    const { name, description, user_ids } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Falta el nombre del equipo." });
    }

    await connection.beginTransaction();

    await connection.query(
      "UPDATE teams SET name = ?, description = ? WHERE id = ?",
      [name, description || null, teamId]
    );

    await connection.query("UPDATE users SET team_id = NULL WHERE team_id = ?", [teamId]);

    const ids = Array.isArray(user_ids)
      ? user_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];

    if (ids.length) {
      await connection.query(
        "UPDATE users SET team_id = ? WHERE id IN (?)",
        [teamId, ids]
      );
    }

    await connection.commit();
    return res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({ message: "Error al actualizar el equipo." });
  } finally {
    connection.release();
  }
});

router.get("/list", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, full_name, email FROM users ORDER BY full_name ASC"
    );
    return res.json({ users: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar usuarios." });
  }
});

router.get("/statuses", requirePermission("organizacion.ver"), (req, res) => {
  return res.json({
    statuses: [
      { id: "active", name: "Activo" },
      { id: "inactive", name: "Inactivo" },
      { id: "pending", name: "Pendiente" },
      { id: "blocked", name: "Bloqueado" }
    ]
  });
});

router.get("/organization-data", requirePermission("organizacion.ver"), async (_req, res) => {
  try {
    const managerColumn = await getManagerColumnName();
    const managerSelect = managerColumn
      ? "MAX(manager.full_name) AS manager_name,"
      : "NULL AS manager_name,";
    const managerJoin = managerColumn
      ? `LEFT JOIN users manager ON manager.id = u.${managerColumn}`
      : "";

    const [userRows] = await db.query(
      `SELECT
        u.id,
        MAX(u.full_name) AS full_name,
        MAX(u.email) AS email,
        MAX(u.phone) AS phone,
        MAX(u.status) AS status,
        MAX(u.last_login_at) AS last_login_at,
        MAX(u.created_at) AS created_at,
        MAX(t.name) AS team_name,
        ${managerSelect}
        GROUP_CONCAT(DISTINCT r.name SEPARATOR ', ') AS role_name
      FROM users u
      LEFT JOIN teams t ON t.id = u.team_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      ${managerJoin}
      GROUP BY u.id
      ORDER BY MAX(u.full_name) ASC`
    );

    const [teamRows] = await db.query(
      `SELECT
        t.id,
        MAX(t.name) AS name,
        MAX(t.description) AS description,
        COUNT(u.id) AS members_count
      FROM teams t
      LEFT JOIN users u ON u.team_id = t.id
      GROUP BY t.id
      ORDER BY MAX(t.name) ASC`
    );

    const totalEmployees = userRows.length;
    const totalAreas = teamRows.length;
    const managerNames = new Set(
      userRows.map((row) => row.manager_name).filter(Boolean)
    );
    const ratioBase = managerNames.size || totalAreas || 0;
    const leaderRatio = ratioBase
      ? `1:${Math.max(1, Math.round(totalEmployees / ratioBase))}`
      : "--";

    return res.json({
      summary: {
        total_employees: totalEmployees,
        total_areas: totalAreas,
        leader_ratio: leaderRatio
      },
      teams: teamRows,
      users: userRows
    });
  } catch (error) {
    console.error("organization-data route error:", error);
    return res.status(500).json({
      message: "Error al cargar la organización.",
      detail: error?.message || String(error)
    });
  }
});

router.get("/organization", requirePermission("organizacion.ver"), async (_req, res) => {
  try {
    const managerColumn = await getManagerColumnName();

    const managerSelect = managerColumn
      ? `MAX(manager.full_name) AS manager_name,`
      : `NULL AS manager_name,`;

    const managerJoin = managerColumn
      ? `LEFT JOIN users manager ON manager.id = u.${managerColumn}`
      : "";

    const [userRows] = await db.query(
      `SELECT
        u.id,
        MAX(u.full_name) AS full_name,
        MAX(u.email) AS email,
        MAX(u.phone) AS phone,
        MAX(u.status) AS status,
        MAX(u.last_login_at) AS last_login_at,
        MAX(u.created_at) AS created_at,
        MAX(t.name) AS team_name,
        ${managerSelect}
        GROUP_CONCAT(DISTINCT r.name SEPARATOR ', ') AS role_name
      FROM users u
      LEFT JOIN teams t ON t.id = u.team_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      ${managerJoin}
      GROUP BY u.id
      ORDER BY MAX(u.full_name) ASC`
    );

    const [teamRows] = await db.query(
      `SELECT
        t.id,
        MAX(t.name) AS name,
        MAX(t.description) AS description,
        COUNT(u.id) AS members_count
      FROM teams t
      LEFT JOIN users u ON u.team_id = t.id
      GROUP BY t.id
      ORDER BY MAX(t.name) ASC`
    );

    const totalEmployees = userRows.length;
    const totalAreas = teamRows.length;
    const managerNames = new Set(
      userRows.map((row) => row.manager_name).filter(Boolean)
    );
    const ratioBase = managerNames.size || totalAreas || 0;
    const leaderRatio = ratioBase
      ? `1:${Math.max(1, Math.round(totalEmployees / ratioBase))}`
      : "--";

    return res.json({
      summary: {
        total_employees: totalEmployees,
        total_areas: totalAreas,
        leader_ratio: leaderRatio
      },
      teams: teamRows,
      users: userRows
    });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Error al cargar la organización." });
  }
});

router.get("/", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        u.id,
        MAX(u.full_name) AS full_name,
        MAX(u.email) AS email,
        MAX(u.phone) AS phone,
        MAX(u.status) AS status,
        MAX(u.last_login_at) AS last_login_at,
        MAX(u.created_at) AS created_at,
        MAX(t.name) AS team_name,
        GROUP_CONCAT(DISTINCT r.name SEPARATOR ', ') AS role_name,
        GROUP_CONCAT(DISTINCT effective_permissions.perm_key SEPARATOR ',') AS permissions
      FROM users u
      LEFT JOIN teams t ON t.id = u.team_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      LEFT JOIN (
        SELECT
          ur.user_id,
          p.perm_key
        FROM user_roles ur
        INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
        INNER JOIN permissions p ON p.id = rp.permission_id
        UNION
        SELECT
          up.user_id,
          p.perm_key
        FROM user_permissions up
        INNER JOIN permissions p ON p.id = up.permission_id
      ) effective_permissions ON effective_permissions.user_id = u.id
      GROUP BY u.id
      ORDER BY u.id DESC`
    );

    return res.json({ users: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar usuarios." });
  }
});

router.get("/:id", requirePermission("organizacion.ver"), async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const managerColumn = await getManagerColumnName();
    const managerSelect = managerColumn
      ? `MAX(u.${managerColumn}) AS manager_id,`
      : `NULL AS manager_id,`;
    const [rows] = await db.query(
      `SELECT 
        u.id,
        MAX(u.full_name) AS full_name,
        MAX(u.email) AS email,
        MAX(u.phone) AS phone,
        ${managerSelect}
        MAX(u.status) AS status,
        MAX(u.team_id) AS team_id,
        MAX(ur.role_id) AS role_id,
        GROUP_CONCAT(DISTINCT effective_permissions.perm_key SEPARATOR ',') AS permissions
      FROM users u
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN (
        SELECT
          ur.user_id,
          p.perm_key
        FROM user_roles ur
        INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
        INNER JOIN permissions p ON p.id = rp.permission_id
        UNION
        SELECT
          up.user_id,
          p.perm_key
        FROM user_permissions up
        INNER JOIN permissions p ON p.id = up.permission_id
      ) effective_permissions ON effective_permissions.user_id = u.id
      WHERE u.id = ?
      GROUP BY u.id
      LIMIT 1`,
      [userId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Usuario no encontrado." });
    }

    return res.json({ user: rows[0] });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar el usuario." });
  }
});

router.post("/:id/permissions", requirePermission("permisos.editar"), async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const permissionId = Number(req.body?.permission_id);

    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ message: "Usuario no valido." });
    }

    if (!Number.isFinite(permissionId) || permissionId <= 0) {
      return res.status(400).json({ message: "Permiso no valido." });
    }

    const [usersFound] = await db.query(
      "SELECT id FROM users WHERE id = ? LIMIT 1",
      [userId]
    );
    if (!usersFound.length) {
      return res.status(404).json({ message: "Usuario no encontrado." });
    }

    const [permissionsFound] = await db.query(
      "SELECT perm_key FROM permissions WHERE id = ? LIMIT 1",
      [permissionId]
    );
    if (!permissionsFound.length) {
      return res.status(404).json({ message: "Permiso no encontrado." });
    }

    await db.query(
      "INSERT IGNORE INTO user_permissions (user_id, permission_id) VALUES (?, ?)",
      [userId, permissionId]
    );

    await logAudit({
      req,
      action: "update",
      module: "users",
      detail: `Asignacion permiso ${permissionsFound[0].perm_key} a usuario ${userId}`
    });

    return res.status(201).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al asignar el permiso." });
  }
});

router.post("/:id/permissions/all", requirePermission("permisos.editar"), async (req, res) => {
  try {
    const userId = Number(req.params.id);

    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ message: "Usuario no valido." });
    }

    const [usersFound] = await db.query(
      "SELECT id FROM users WHERE id = ? LIMIT 1",
      [userId]
    );
    if (!usersFound.length) {
      return res.status(404).json({ message: "Usuario no encontrado." });
    }

    await db.query(
      `INSERT IGNORE INTO user_permissions (user_id, permission_id)
       SELECT ?, id
       FROM permissions`,
      [userId]
    );

    await logAudit({
      req,
      action: "update",
      module: "users",
      detail: `Asignacion de todos los permisos a usuario ${userId}`
    });

    return res.status(201).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al asignar todos los permisos." });
  }
});

router.delete("/:id/permissions/:permissionId", requirePermission("permisos.editar"), async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const permissionId = Number(req.params.permissionId);

    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ message: "Usuario no valido." });
    }

    if (!Number.isFinite(permissionId) || permissionId <= 0) {
      return res.status(400).json({ message: "Permiso no valido." });
    }

    const [result] = await db.query(
      "DELETE FROM user_permissions WHERE user_id = ? AND permission_id = ?",
      [userId, permissionId]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "El permiso no estaba asignado de forma directa." });
    }

    await logAudit({
      req,
      action: "update",
      module: "users",
      detail: `Eliminacion permiso ${permissionId} de usuario ${userId}`
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar el permiso." });
  }
});

router.patch("/:id", requirePermission("organizacion.editar"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const userId = Number(req.params.id);
    const {
      full_name,
      email,
      password,
      role_id,
      team_id,
      position_name,
      area_name,
      status,
      phone,
      manager_id
    } = req.body;

    if (!full_name || !email) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    await connection.beginTransaction();

    const resolvedTeamId = await ensureTeamId(connection, team_id, area_name);
    const resolvedRoleId = await ensureRoleId(connection, role_id, position_name);

    const fields = ["full_name = ?", "email = ?", "phone = ?", "status = ?", "team_id = ?"];
    const params = [
      full_name,
      email,
      phone || null,
      status || "pending",
      resolvedTeamId
    ];
    const managerColumn = await getManagerColumnName();

    if (managerColumn) {
      fields.push(`${managerColumn} = ?`);
      params.push(manager_id ? Number(manager_id) : null);
    }

    if (password) {
      const passwordHash = hashPassword(String(password));
      fields.push("password_hash = ?");
      params.push(passwordHash);
    }

    params.push(userId);
    await connection.query(
      `UPDATE users SET ${fields.join(", ")} WHERE id = ?`,
      params
    );

    if (role_id !== undefined || position_name !== undefined) {
      await connection.query("DELETE FROM user_roles WHERE user_id = ?", [userId]);
      if (resolvedRoleId) {
        await connection.query(
          "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
          [userId, resolvedRoleId]
        );
      }
    }

    await logAudit({
      req,
      action: "update",
      module: "users",
      detail: `Actualizacion de usuario ${userId}`
    });

    await connection.commit();
    return res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El correo ya existe." });
    }
    return res.status(500).json({ message: "Error al actualizar el usuario." });
  } finally {
    connection.release();
  }
});

router.patch("/:id/status", requirePermission("organizacion.editar"), async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const { status } = req.body;
    const allowed = ["active", "inactive", "pending", "blocked"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Estado no valido." });
    }

    await db.query("UPDATE users SET status = ? WHERE id = ?", [status, userId]);
    await logAudit({
      req,
      action: "update",
      module: "users",
      detail: `Cambio de estado usuario ${userId} -> ${status}`
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al actualizar el estado." });
  }
});

router.delete("/:id", requirePermission("organizacion.editar"), async (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ message: "Usuario no valido." });
    }

    const [result] = await db.query("DELETE FROM users WHERE id = ?", [userId]);
    if (!result.affectedRows) {
      return res.status(404).json({ message: "Usuario no encontrado." });
    }

    void logAudit({
      req,
      action: "delete",
      module: "users",
      detail: `Elimino usuario ${userId}`
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({
      message: "Error al eliminar el usuario.",
      detail: error?.message || String(error)
    });
  }
});

export default router;
