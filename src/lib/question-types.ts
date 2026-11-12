/** 纯类型与常量模块：客户端/服务端共用，严禁引入 db（better-sqlite3） */

export type QuestionType =
  | "choice"
  | "multi"
  | "text"
  | "rating"
  | "limited_choice"
  | "dropdown"
  | "nps"
  | "date"
  | "number"
  | "yesno";

/** 选项数据结构：label 为选项文字，limit=0 表示不限量 */
export interface OptionItem {
  label: string;
  limit: number;
}

/** number 题型借用 options 列存的范围配置 */
export interface NumberConfig {
  min?: number;
  max?: number;
}

/** 有选项列表、可复用选项编辑器的题型 */
export const OPTION_LIST_TYPES: QuestionType[] = ["choice", "multi", "limited_choice", "dropdown"];

export interface QuestionData {
  id?: string;
  type: QuestionType;
  title: string;
  options?: (string | OptionItem)[] | NumberConfig;
  required?: boolean;
  redirect_url?: string;
  image_url?: string;
  order?: number;
}
