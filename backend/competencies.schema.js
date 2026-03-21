import { db } from "./db.js";

export const initCompetenciesSchema = async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS competencies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(40) NOT NULL UNIQUE,
      name VARCHAR(160) NOT NULL,
      description TEXT NOT NULL,
      type VARCHAR(30) NOT NULL,
      weight DECIMAL(5,2) NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'Activo',
      created_on DATE NOT NULL,
      review_on DATE NOT NULL,
      updated_on DATE NOT NULL,
      evaluated_in VARCHAR(140) NOT NULL,
      evaluations_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
};
