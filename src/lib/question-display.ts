/** 题型与答案的展示映射（表格单元格等复用） */
const TYPE_LABELS: Record<string, string> = {
  choice: "单选",
  limited_choice: "限量单选",
  multi: "多选",
  text: "填空",
  rating: "评分",
  dropdown: "下拉",
  nps: "NPS",
  yesno: "判断",
  date: "日期",
  number: "数字",
};

export function typeLabel(t: string): string {
  return TYPE_LABELS[t] ?? t;
}

/** 多选值 "[\"a\",\"b\"]" → ["a","b"]；解析失败返回 null */
function parseMulti(raw: string): string[] | null {
  if (!raw.startsWith("[")) return null;
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : null;
  } catch {
    return null;
  }
}

export function formatCellValue(qType: string, raw: string | undefined): string {
  if (raw === undefined || raw === "") return "";
  if (qType === "multi") {
    const arr = parseMulti(raw);
    if (arr) return arr.join("、");
  }
  return raw;
}
