import { db } from "./db.js";

const MANAGER_COLUMN_CANDIDATES = [
  "manager_id",
  "direct_manager_id",
  "leader_id",
  "supervisor_id",
  "reports_to_user_id"
];

const escapeIdentifier = (value) => `\`${String(value).replace(/`/g, "``")}\``;

const buildIndexName = (tableName, columnName) =>
  `idx_${tableName}_${columnName}`.slice(0, 64);

const indexExists = async (tableName, columnName) => {
  const [rows] = await db.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName]
  );

  return rows.length > 0;
};

const ensureIndex = async (tableName, columnName) => {
  if (!(await indexExists(tableName, columnName))) {
    await db.query(
      `CREATE INDEX ${escapeIdentifier(buildIndexName(tableName, columnName))}
       ON ${escapeIdentifier(tableName)} (${escapeIdentifier(columnName)})`
    );
  }
};

export const initUserDeletionSchema = async () => {
  const [userColumns] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'`
  );

  const managerColumn = MANAGER_COLUMN_CANDIDATES.find((columnName) =>
    userColumns.some((row) => row.COLUMN_NAME === columnName)
  );
  if (managerColumn) {
    await ensureIndex("users", managerColumn);
  }

  const [auditLogColumns] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'audit_logs'
       AND COLUMN_NAME = 'user_id'`
  );
  if (auditLogColumns.length) {
    await ensureIndex("audit_logs", "user_id");
  }

  const [references] = await db.query(
    `SELECT DISTINCT
      k.TABLE_NAME AS table_name,
      k.COLUMN_NAME AS column_name
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    WHERE k.TABLE_SCHEMA = DATABASE()
      AND k.REFERENCED_TABLE_NAME = 'users'
      AND k.REFERENCED_COLUMN_NAME = 'id'`
  );

  for (const reference of references) {
    await ensureIndex(reference.table_name, reference.column_name);
  }
};
