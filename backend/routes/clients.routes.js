import { Router } from "express";
import crypto from "crypto";
import { db } from "../db.js";
import { logAudit } from "../utils/audit.js";

const router = Router();

const hashPassword = (password) =>
  crypto.createHash("sha256").update(password).digest("hex");

router.get("/", async (_req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        id,
        full_name,
        email,
        company,
        phone,
        rfc,
        responsible_name,
        status,
        last_login_at,
        created_at
      FROM clients
      ORDER BY id DESC`
    );
    return res.json({ clients: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar clientes." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const clientId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT
        id,
        full_name,
        email,
        company,
        phone,
        rfc,
        responsible_name,
        status
      FROM clients
      WHERE id = ?
      LIMIT 1`,
      [clientId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Cliente no encontrado." });
    }
    return res.json({ client: rows[0] });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar cliente." });
  }
});

router.post("/", async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      company,
      phone,
      rfc,
      responsible_name,
      status
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    const passwordHash = hashPassword(String(password));
    const normalizedStatus = status || "active";

    const [result] = await db.query(
      `INSERT INTO clients
        (full_name, email, password_hash, company, phone, rfc, responsible_name, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        full_name,
        email,
        passwordHash,
        company || null,
        phone || null,
        rfc || null,
        responsible_name || null,
        normalizedStatus
      ]
    );

    await logAudit({
      req,
      action: "create",
      module: "clients",
      detail: `Alta de cliente ${full_name}`
    });

    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El correo ya existe." });
    }
    return res.status(500).json({ message: "Error al guardar cliente." });
  }
});

router.patch("/:id", async (req, res) => {
  try {
    const clientId = Number(req.params.id);
    const {
      full_name,
      email,
      password,
      company,
      phone,
      rfc,
      responsible_name,
      status
    } = req.body;

    if (!full_name || !email) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    const fields = [
      "full_name = ?",
      "email = ?",
      "company = ?",
      "phone = ?",
      "rfc = ?",
      "responsible_name = ?",
      "status = ?"
    ];
    const params = [
      full_name,
      email,
      company || null,
      phone || null,
      rfc || null,
      responsible_name || null,
      status || "active"
    ];

    if (password) {
      fields.push("password_hash = ?");
      params.push(hashPassword(String(password)));
    }

    params.push(clientId);

    await db.query(`UPDATE clients SET ${fields.join(", ")} WHERE id = ?`, params);
    await logAudit({
      req,
      action: "update",
      module: "clients",
      detail: `Actualizacion de cliente ${clientId}`
    });
    return res.json({ ok: true });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "El correo ya existe." });
    }
    return res.status(500).json({ message: "Error al actualizar cliente." });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const clientId = Number(req.params.id);
    const { status } = req.body;
    const allowed = ["active", "inactive", "pending", "blocked"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Estado no valido." });
    }
    await db.query("UPDATE clients SET status = ? WHERE id = ?", [status, clientId]);
    await logAudit({
      req,
      action: "update",
      module: "clients",
      detail: `Cambio de estado cliente ${clientId} -> ${status}`
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al actualizar estado." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const clientId = Number(req.params.id);
    await db.query("DELETE FROM clients WHERE id = ?", [clientId]);
    await logAudit({
      req,
      action: "delete",
      module: "clients",
      detail: `Elimino cliente ${clientId}`
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: "Error al eliminar cliente." });
  }
});

export default router;
