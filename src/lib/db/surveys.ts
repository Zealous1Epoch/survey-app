import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export interface Survey {
  id: string;
  title: string;
  description: string;
  redirect_url: string;
  finish_type: string;   // text | image | link
  finish_text: string | null;
  finish_image: string;
  answer_mode: string;   // one_by_one | all
  title_font_size: number; // 答题页标题字号 px
  user_id: string | null;
  created_at: string;
}

export const FINISH_TYPES = ["text", "image", "link"] as const;
export const ANSWER_MODES = ["one_by_one", "all"] as const;
export const DEFAULT_TITLE_FONT_SIZE = 22; // 与答题页旧硬编码一致
export const TITLE_FONT_SIZE_MIN = 16;
export const TITLE_FONT_SIZE_MAX = 40;

/** 白名单清洗：非法值回退默认，供创建/更新接口共用 */
export function sanitizeFinishFields(data: {
  finish_type?: unknown;
  finish_text?: unknown;
  finish_image?: unknown;
  answer_mode?: unknown;
  title_font_size?: unknown;
}) {
  const n = Math.round(Number(data.title_font_size));
  return {
    finish_type: FINISH_TYPES.includes(data.finish_type as any) ? (data.finish_type as string) : "text",
    finish_text: typeof data.finish_text === "string" ? data.finish_text.slice(0, 5000) : "",
    finish_image: typeof data.finish_image === "string" ? data.finish_image.slice(0, 2000) : "",
    answer_mode: ANSWER_MODES.includes(data.answer_mode as any) ? (data.answer_mode as string) : "one_by_one",
    title_font_size:
      Number.isFinite(n) && n >= TITLE_FONT_SIZE_MIN && n <= TITLE_FONT_SIZE_MAX
        ? n
        : DEFAULT_TITLE_FONT_SIZE,
  };
}

export interface SurveyWithCounts extends Survey {
  question_count: number;
  response_count: number;
  creator_name: string | null;
}

/** 获取问卷列表，可选按 userId 过滤；带创建人用户名 */
export async function getSurveys(userId?: string): Promise<SurveyWithCounts[]> {
  const db = await getDb();
  let sql = `SELECT s.*, u.username as creator_name,
      (SELECT COUNT(*) FROM questions WHERE survey_id = s.id) as question_count,
      (SELECT COUNT(DISTINCT r.submission_id) FROM responses r WHERE r.survey_id = s.id AND r.submission_id != '') as response_count
     FROM surveys s LEFT JOIN users u ON u.id = s.user_id`;
  const params: string[] = [];

  if (userId) {
    sql += " WHERE s.user_id = ?";
    params.push(userId);
  }

  sql += " ORDER BY s.created_at DESC";
  const [rows] = await db.query(sql, params);
  return rows as SurveyWithCounts[];
}

export async function getSurvey(id: string): Promise<Survey | null> {
  const db = await getDb();
  const [rows] = await db.execute(
    "SELECT * FROM surveys WHERE id = ?",
    [id]
  );
  const list = rows as Survey[];
  return list.length > 0 ? list[0] : null;
}

export async function createSurvey(data: {
  title: string;
  description?: string;
  redirect_url?: string;
  finish_type?: string;
  finish_text?: string;
  finish_image?: string;
  answer_mode?: string;
  title_font_size?: unknown;
  userId: string;
}): Promise<Survey> {
  const db = await getDb();
  const id = uuid();
  const now = new Date().toISOString();
  const finish = sanitizeFinishFields(data);
  await db.execute(
    "INSERT INTO surveys (id, title, description, redirect_url, finish_type, finish_text, finish_image, answer_mode, title_font_size, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, data.title, data.description ?? "", data.redirect_url ?? "", finish.finish_type, finish.finish_text, finish.finish_image, finish.answer_mode, finish.title_font_size, data.userId, now]
  );
  return {
    id,
    title: data.title,
    description: data.description ?? "",
    redirect_url: data.redirect_url ?? "",
    finish_type: finish.finish_type,
    finish_text: finish.finish_text,
    finish_image: finish.finish_image,
    answer_mode: finish.answer_mode,
    title_font_size: finish.title_font_size,
    user_id: data.userId,
    created_at: now,
  };
}

export async function updateSurvey(
  id: string,
  data: {
    title?: string;
    description?: string;
    redirect_url?: string;
    finish_type?: string;
    finish_text?: string;
    finish_image?: string;
    answer_mode?: string;
    title_font_size?: number;
  }
): Promise<boolean> {
  const db = await getDb();
  const fields: string[] = [];
  const values: (string | number | undefined)[] = [];

  if (data.title !== undefined) { fields.push("title = ?"); values.push(data.title); }
  if (data.description !== undefined) { fields.push("description = ?"); values.push(data.description); }
  if (data.redirect_url !== undefined) { fields.push("redirect_url = ?"); values.push(data.redirect_url); }
  if (data.finish_type !== undefined) { fields.push("finish_type = ?"); values.push(data.finish_type); }
  if (data.finish_text !== undefined) { fields.push("finish_text = ?"); values.push(data.finish_text); }
  if (data.finish_image !== undefined) { fields.push("finish_image = ?"); values.push(data.finish_image); }
  if (data.answer_mode !== undefined) { fields.push("answer_mode = ?"); values.push(data.answer_mode); }
  if (data.title_font_size !== undefined) { fields.push("title_font_size = ?"); values.push(data.title_font_size); }

  if (fields.length === 0) return false;

  values.push(id);
  const [result] = await db.query(
    `UPDATE surveys SET ${fields.join(", ")} WHERE id = ?`,
    values
  );
  return (result as any).affectedRows > 0;
}

export async function deleteSurvey(id: string): Promise<boolean> {
  const db = await getDb();
  const [result] = await db.execute("DELETE FROM surveys WHERE id = ?", [id]);
  return (result as any).affectedRows > 0;
}