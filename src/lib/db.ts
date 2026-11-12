import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "survey.db");

let db: Database.Database | null = null;

/** 允许的题目类型 SQL CHECK 片段——唯一来源，新增题型改这里 */
const TYPE_CHECK = `CHECK(type IN ('choice','multi','text','rating','limited_choice','dropdown','nps','date','number','yesno'))`;

export function getDb(): Database.Database {
  if (db) return db;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS surveys (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      redirect_url TEXT DEFAULT '',
      payment_enabled INTEGER DEFAULT 0,
      payment_qr TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      survey_id TEXT NOT NULL,
      type TEXT NOT NULL ${TYPE_CHECK},
      title TEXT NOT NULL,
      options TEXT DEFAULT '[]',
      required INTEGER DEFAULT 1,
      redirect_url TEXT DEFAULT '',
      "order" INTEGER DEFAULT 0,
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS responses (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      survey_id TEXT NOT NULL,
      value TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_questions_survey ON questions(survey_id);
    CREATE INDEX IF NOT EXISTS idx_responses_survey ON responses(survey_id);
    CREATE INDEX IF NOT EXISTS idx_responses_question ON responses(question_id);
      `);

  // Migration: add image_url column if missing
  const qCols = db.pragma("table_info(questions)") as Array<{ name: string }>;
  if (!qCols.some((c) => c.name === "image_url")) {
    db.exec(`ALTER TABLE questions ADD COLUMN image_url TEXT DEFAULT ''`);
  }

  // Migration: add submission_id column if missing
  const rCols = db.pragma("table_info(responses)") as Array<{ name: string }>;
  if (!rCols.some((c) => c.name === "submission_id")) {
    db.exec(`ALTER TABLE responses ADD COLUMN submission_id TEXT DEFAULT ''`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_responses_submission ON responses(submission_id)`);
  }

  // Migration v2: 扩展题目类型 CHECK（limited_choice + 批1 五新题型）
  // 旧 v1 迁移的库（user_version=1）只含 limited_choice，需重建表放宽约束
  // 使用 user_version 避免依赖 SQL 字符串匹配
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version < 2) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS questions_new (
        id TEXT PRIMARY KEY,
        survey_id TEXT NOT NULL,
        type TEXT NOT NULL ${TYPE_CHECK},
        title TEXT NOT NULL,
        options TEXT DEFAULT '[]',
        required INTEGER DEFAULT 1,
        redirect_url TEXT DEFAULT '',
        "order" INTEGER DEFAULT 0,
        image_url TEXT DEFAULT '',
        FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
      );
      INSERT INTO questions_new (id, survey_id, type, title, options, required, redirect_url, "order", image_url)
        SELECT id, survey_id, type, title, options, required, redirect_url, "order", image_url FROM questions;
      DROP TABLE questions;
      ALTER TABLE questions_new RENAME TO questions;
      CREATE INDEX IF NOT EXISTS idx_questions_survey ON questions(survey_id);
    `);
    db.pragma("user_version = 2");
  }

  // Migration: 提交后收款码展示（payment_enabled / payment_qr）
  const sCols = db.pragma("table_info(surveys)") as Array<{ name: string }>;
  if (!sCols.some((c) => c.name === "payment_enabled")) {
    db.exec(`ALTER TABLE surveys ADD COLUMN payment_enabled INTEGER DEFAULT 0`);
  }
  if (!sCols.some((c) => c.name === "payment_qr")) {
    db.exec(`ALTER TABLE surveys ADD COLUMN payment_qr TEXT DEFAULT ''`);
  }

  return db;
}
