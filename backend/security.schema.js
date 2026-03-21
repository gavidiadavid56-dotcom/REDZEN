import { db } from "./db.js";

const BASE_PERMISSIONS = [
  ["organizacion.ver", "Ver organizacion"],
  ["organizacion.editar", "Editar organizacion"],
  ["organizacion.insertar", "Insertar organizacion"],
  ["competencias.ver", "Ver competencias"],
  ["competencias.editar", "Editar competencias"],
  ["competencias.insertar", "Insertar competencias"],
  ["puestos.ver", "Ver puestos"],
  ["puestos.editar", "Editar puestos"],
  ["puestos.insertar", "Insertar puestos"],
  ["evaluaciones.ver", "Ver evaluaciones propias"],
  ["evaluaciones.ver_todas", "Ver todas las evaluaciones"],
  ["evaluaciones.editar", "Editar evaluaciones"],
  ["evaluaciones.insertar", "Insertar evaluaciones"],
  ["permisos.ver", "Ver permisos"],
  ["permisos.editar", "Editar permisos"],
  ["permisos.insertar", "Insertar permisos"]
];

export const initSecuritySchema = async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS permissions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      perm_key VARCHAR(190) NOT NULL UNIQUE,
      description VARCHAR(255) NULL
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id INT NOT NULL,
      permission_id INT NOT NULL,
      PRIMARY KEY (role_id, permission_id)
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS user_permissions (
      user_id INT NOT NULL,
      permission_id INT NOT NULL,
      PRIMARY KEY (user_id, permission_id)
    )
  `);

  for (const [permKey, description] of BASE_PERMISSIONS) {
    await db.query(
      `INSERT INTO permissions (perm_key, description)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE description = VALUES(description)`,
      [permKey, description]
    );
  }

  const [roleTableRows] = await db.query("SHOW TABLES LIKE 'roles'");
  if (!roleTableRows.length) {
    return;
  }

  const [adminRoles] = await db.query(
    `SELECT id
     FROM roles
     WHERE LOWER(name) LIKE '%admin%'
        OR LOWER(name) LIKE '%administrador%'
        OR is_system = 1`
  );

  if (adminRoles.length) {
    const [permissionRows] = await db.query("SELECT id FROM permissions");
    for (const role of adminRoles) {
      for (const permission of permissionRows) {
        await db.query(
          `INSERT IGNORE INTO role_permissions (role_id, permission_id)
           VALUES (?, ?)`,
          [Number(role.id), Number(permission.id)]
        );
      }
    }
  }
};
