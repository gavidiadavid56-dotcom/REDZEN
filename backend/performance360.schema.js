import { db } from "./db.js";

const columnExists = async (tableName, columnName) => {
  const [rows] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName]
  );
  return Boolean(rows.length);
};

export const initPerformance360Schema = async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_employees (
      id INT AUTO_INCREMENT PRIMARY KEY,
      full_name VARCHAR(160) NOT NULL,
      email VARCHAR(190) NULL UNIQUE,
      position_title VARCHAR(140) NULL,
      department VARCHAR(140) NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_competencies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(160) NOT NULL,
      skill_type VARCHAR(20) NOT NULL,
      description TEXT NULL,
      target_score DECIMAL(4,2) NOT NULL DEFAULT 4.00,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_evaluations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      evaluated_employee_id INT NOT NULL,
      evaluator_employee_id INT NULL,
      evaluator_name VARCHAR(160) NOT NULL,
      evaluator_relationship VARCHAR(20) NOT NULL,
      period_label VARCHAR(80) NOT NULL,
      overall_comment TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_q360_eval_employee
        FOREIGN KEY (evaluated_employee_id) REFERENCES q360_employees(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_q360_eval_evaluator
        FOREIGN KEY (evaluator_employee_id) REFERENCES q360_employees(id)
        ON DELETE SET NULL
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_evaluation_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      evaluation_id INT NOT NULL,
      competency_id INT NOT NULL,
      question_id INT NULL,
      score DECIMAL(4,2) NOT NULL,
      comment TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_q360_item_evaluation
        FOREIGN KEY (evaluation_id) REFERENCES q360_evaluations(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_q360_item_competency
        FOREIGN KEY (competency_id) REFERENCES q360_competencies(id)
        ON DELETE CASCADE
    )
  `);

  if (!(await columnExists("q360_evaluation_items", "question_id"))) {
    await db.query(`
      ALTER TABLE q360_evaluation_items
      ADD COLUMN question_id INT NULL AFTER competency_id
    `);
  }

  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_questions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      competency_id INT NOT NULL,
      prompt TEXT NOT NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_q360_question_competency
        FOREIGN KEY (competency_id) REFERENCES q360_competencies(id)
        ON DELETE CASCADE
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS q360_capa_plans (
      id INT AUTO_INCREMENT PRIMARY KEY,
      employee_id INT NOT NULL,
      competency_id INT NULL,
      title VARCHAR(200) NOT NULL,
      action_type VARCHAR(20) NOT NULL,
      gap_score DECIMAL(5,2) NULL,
      root_cause TEXT NULL,
      action_steps TEXT NULL,
      owner_name VARCHAR(160) NULL,
      due_date DATE NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'open',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_q360_capa_employee
        FOREIGN KEY (employee_id) REFERENCES q360_employees(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_q360_capa_competency
        FOREIGN KEY (competency_id) REFERENCES q360_competencies(id)
        ON DELETE SET NULL
    )
  `);
};
