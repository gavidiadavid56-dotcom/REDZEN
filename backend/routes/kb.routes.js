import { Router } from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import { fileURLToPath } from "url";
import { db } from "../db.js";

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsRoot = path.resolve(__dirname, "..", "..", "uploads", "kb");

if (!fs.existsSync(uploadsRoot)) {
  fs.mkdirSync(uploadsRoot, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsRoot);
  },
  filename: (req, file, cb) => {
    const safeName = String(file.originalname || "documento")
      .replace(/[^a-zA-Z0-9.\-_]/g, "_");
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${req.params.id}-${unique}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

const normalizeTags = (value) => {
  if (!value) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.map((tag) => String(tag).trim()).filter(Boolean);
  }
  return String(value)
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

const tagsToString = (tags) => normalizeTags(tags).join(",");

router.get("/articles", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        a.id,
        a.title,
        a.summary,
        a.type,
        a.status,
        a.author,
        DATE_FORMAT(a.updated_at, '%Y-%m-%d') AS updated,
        a.views,
        a.rating,
        a.tags,
        a.doc_name,
        a.doc_path,
        a.doc_mime,
        a.doc_size,
        c.name AS category
      FROM knowledge_articles a
      LEFT JOIN knowledge_categories c ON c.id = a.category_id
      ORDER BY a.updated_at DESC, a.id DESC`
    );

    const articles = rows.map((row) => ({
      ...row,
      tags: normalizeTags(row.tags),
      doc_url: row.doc_path ? `/uploads/kb/${row.doc_path}` : null
    }));

    return res.json({ articles });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar articulos." });
  }
});

router.get("/categories", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        c.id,
        c.name,
        c.description,
        COUNT(a.id) AS count
      FROM knowledge_categories c
      LEFT JOIN knowledge_articles a ON a.category_id = c.id
      GROUP BY c.id
      ORDER BY c.name ASC`
    );

    return res.json({ categories: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar categorias." });
  }
});

router.get("/feedback", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
        f.id,
        f.comment,
        f.rating,
        f.created_at,
        a.title
      FROM knowledge_feedback f
      LEFT JOIN knowledge_articles a ON a.id = f.article_id
      ORDER BY f.created_at DESC
      LIMIT 6`
    );

    return res.json({ feedback: rows });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar feedback." });
  }
});

router.post("/articles", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const {
      title,
      summary,
      category,
      type,
      status,
      author,
      tags
    } = req.body;

    if (!title || !summary || !category) {
      return res.status(400).json({ message: "Faltan campos obligatorios." });
    }

    await connection.beginTransaction();

    const [existing] = await connection.query(
      "SELECT id FROM knowledge_categories WHERE name = ? LIMIT 1",
      [category]
    );

    let categoryId = existing[0]?.id;
    if (!categoryId) {
      const [categoryResult] = await connection.query(
        "INSERT INTO knowledge_categories (name) VALUES (?)",
        [category]
      );
      categoryId = categoryResult.insertId;
    }

    const [result] = await connection.query(
      `INSERT INTO knowledge_articles
        (title, summary, category_id, type, status, author, updated_at, tags)
        VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [
        title,
        summary,
        categoryId,
        type || "guide",
        status || "draft",
        author || "Equipo soporte",
        tagsToString(tags)
      ]
    );

    await connection.commit();
    return res.status(201).json({ id: result.insertId });
  } catch (error) {
    await connection.rollback();
    console.error("KB POST /articles error:", error);
    return res.status(500).json({
      message: "Error al guardar el articulo.",
      detail: error?.message || null
    });
  } finally {
    connection.release();
  }
});

router.get("/articles/:id/document", async (req, res) => {
  try {
    const articleId = Number(req.params.id);
    const [rows] = await db.query(
      `SELECT id, doc_name, doc_path, doc_mime, doc_size
       FROM knowledge_articles WHERE id = ? LIMIT 1`,
      [articleId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Articulo no encontrado." });
    }

    const doc = rows[0];
    return res.json({
      document: doc.doc_path
        ? {
            name: doc.doc_name,
            mime: doc.doc_mime,
            size: doc.doc_size,
            url: `/uploads/kb/${doc.doc_path}`
          }
        : null
    });
  } catch (error) {
    return res.status(500).json({ message: "Error al cargar documento." });
  }
});

router.post("/articles/:id/document", upload.single("file"), async (req, res) => {
  const connection = await db.getConnection();
  try {
    const articleId = Number(req.params.id);
    if (!req.file) {
      return res.status(400).json({ message: "Archivo requerido." });
    }

    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT doc_path FROM knowledge_articles WHERE id = ? LIMIT 1",
      [articleId]
    );

    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Articulo no encontrado." });
    }

    const previousPath = rows[0].doc_path;
    if (previousPath) {
      const oldFile = path.join(uploadsRoot, previousPath);
      if (fs.existsSync(oldFile)) {
        fs.unlinkSync(oldFile);
      }
    }

    await connection.query(
      `UPDATE knowledge_articles
       SET doc_name = ?, doc_path = ?, doc_mime = ?, doc_size = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        req.file.originalname,
        req.file.filename,
        req.file.mimetype,
        req.file.size,
        articleId
      ]
    );

    await connection.commit();
    return res.json({
      ok: true,
      document: {
        name: req.file.originalname,
        mime: req.file.mimetype,
        size: req.file.size,
        url: `/uploads/kb/${req.file.filename}`
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error("KB POST /articles/:id/document error:", error);
    return res.status(500).json({ message: "Error al guardar documento." });
  } finally {
    connection.release();
  }
});

router.delete("/articles/:id/document", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const articleId = Number(req.params.id);
    await connection.beginTransaction();
    const [rows] = await connection.query(
      "SELECT doc_path FROM knowledge_articles WHERE id = ? LIMIT 1",
      [articleId]
    );

    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Articulo no encontrado." });
    }

    const previousPath = rows[0].doc_path;
    if (previousPath) {
      const oldFile = path.join(uploadsRoot, previousPath);
      if (fs.existsSync(oldFile)) {
        fs.unlinkSync(oldFile);
      }
    }

    await connection.query(
      "UPDATE knowledge_articles SET doc_name = NULL, doc_path = NULL, doc_mime = NULL, doc_size = NULL WHERE id = ?",
      [articleId]
    );

    await connection.commit();
    return res.json({ ok: true });
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({ message: "Error al eliminar documento." });
  } finally {
    connection.release();
  }
});

export default router;
