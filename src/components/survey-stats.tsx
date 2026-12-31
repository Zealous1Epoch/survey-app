"use client";

/** 数据页展示组件：单题统计明细（按题型精修） */

export interface QStat {
  total: number;
  values: Record<string, number>;
}

export interface StatQuestion {
  id: string;
  title: string;
  type: string;
  /** API 已解析：选项数组（string|{label}[]）或 number 题的范围对象 */
  options: unknown;
  stats: QStat;
}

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

/** 选项定义顺序的 label 列表；非数组选项（number 范围对象/脏数据）返回 null */
function optionLabels(options: unknown): string[] | null {
  if (!Array.isArray(options)) return null;
  return options.map((o) =>
    typeof o === "string" ? o : o && typeof o === "object" && "label" in o ? String((o as { label: unknown }).label) : ""
  );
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

/** 多选统计：按"答案组合"计的 values 拆散成按单个选项累加 */
export function multiFreq(stats: QStat): QStat {
  const per: Record<string, number> = {};
  let total = 0;
  for (const [combo, cnt] of Object.entries(stats.values)) {
    const arr = parseMulti(combo);
    if (arr === null) {
      per[combo] = (per[combo] ?? 0) + cnt;
      total += cnt;
      continue;
    }
    if (arr.length === 0) continue; // 空数组组合不计人
    total += cnt;
    for (const item of arr) per[item] = (per[item] ?? 0) + cnt;
  }
  return { total, values: per };
}

/** 条形分布列表：单选题按选项定义顺序（含 0 选项），其余按频次降序 */
function barEntries(q: StatQuestion, stats: QStat): Array<[string, number]> {
  if (q.type === "multi") {
    const freq = multiFreq(stats);
    const labels = optionLabels(q.options)?.filter((l) => l !== "") ?? null;
    if (labels) {
      const inOrder = labels.map((l) => [l, freq.values[l] ?? 0] as [string, number]);
      const extras = Object.entries(freq.values).filter(([v]) => !labels.includes(v));
      return [...inOrder, ...extras.sort((a, b) => b[1] - a[1])];
    }
    return Object.entries(freq.values).sort((a, b) => b[1] - a[1]);
  }
  if (q.type === "yesno") {
    return ["是", "否"].map((l) => [l, stats.values[l] ?? 0] as [string, number]);
  }
  if (q.type === "choice" || q.type === "dropdown" || q.type === "limited_choice") {
    const labels = optionLabels(q.options)?.filter((l) => l !== "") ?? null;
    if (labels && labels.length > 0) {
      const inOrder = labels.map((l) => [l, stats.values[l] ?? 0] as [string, number]);
      const extras = Object.entries(stats.values).filter(([v]) => !labels.includes(v));
      return [...inOrder, ...extras.sort((a, b) => b[1] - a[1])];
    }
    return Object.entries(stats.values).sort((a, b) => b[1] - a[1]);
  }
  return Object.entries(stats.values).sort((a, b) => b[1] - a[1]);
}

function ratingAvg(stats: QStat): number | null {
  let sum = 0;
  let n = 0;
  for (const [k, c] of Object.entries(stats.values)) {
    const v = Number(k);
    if (Number.isInteger(v) && v >= 1 && v <= 5) {
      sum += v * c;
      n += c;
    }
  }
  return n === 0 ? null : Math.round((sum / n) * 100) / 100;
}

function npsStats(stats: QStat): { promo: number; pass: number; detr: number; score: number } | null {
  if (stats.total <= 0) return null;
  let promo = 0;
  let pass = 0;
  let detr = 0;
  for (const [k, c] of Object.entries(stats.values)) {
    const n = Number(k);
    if (n >= 9) promo += c;
    else if (n <= 6) detr += c;
    else pass += c;
  }
  return { promo, pass, detr, score: Math.round(((promo - detr) / stats.total) * 100) };
}

function numberStats(stats: QStat): { count: number; avg: number; min: number; max: number } | null {
  const parts: number[] = [];
  for (const [k, c] of Object.entries(stats.values)) {
    const n = Number(k);
    if (Number.isFinite(n)) for (let i = 0; i < Math.min(c, 2000); i++) parts.push(n);
  }
  if (parts.length === 0) return null;
  const sum = parts.reduce((a, b) => a + b, 0);
  return {
    count: parts.length,
    avg: Math.round((sum / parts.length) * 100) / 100,
    min: Math.min(...parts),
    max: Math.max(...parts),
  };
}
/** 单题明细主体（按题型精修渲染） */
export function QuestionStatDetail({ question, stats }: { question: StatQuestion; stats: QStat }) {
  const t = question.type;

  /* 评分：均分大字 + 1-5 分布（含 0） */
  if (t === "rating") {
    const avg = ratingAvg(stats);
    return (
      <div>
        {avg !== null && (
          <div style={{ textAlign: "center", margin: "0.25rem 0 1rem" }}>
            <span className="nums" style={{ fontSize: 44, fontWeight: 700, color: "var(--primary)" }}>
              {avg}
            </span>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>平均评分 · 满分 5</p>
          </div>
        )}
        <BarList
          entries={[1, 2, 3, 4, 5].map((n) => [String(n), stats.values[String(n)] ?? 0] as [string, number])}
          total={stats.total}
          labelSuffix=" 分"
        />
      </div>
    );
  }

  /* NPS：净分 + 三段占比 + 0-10 分布 */
  if (t === "nps") {
    const nps = npsStats(stats);
    if (!nps) return <Empty />;
    return (
      <div>
        <div style={{ textAlign: "center", margin: "0.25rem 0 1rem" }}>
          <span className="nums" style={{ fontSize: 44, fontWeight: 700, color: "var(--primary)" }}>
            {nps.score > 0 ? `+${nps.score}` : nps.score}
          </span>
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>NPS 净推荐值</p>
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: "1.25rem" }}>
          {([
            ["推荐者 9-10", nps.promo, "var(--accent-green)"],
            ["中立者 7-8", nps.pass, "var(--text-muted)"],
            ["贬损者 0-6", nps.detr, "var(--accent)"],
          ] as [string, number, string][]).map(([label, cnt, color]) => (
            <div key={label} className="flex-1 rounded-md px-3 py-2 text-center" style={{ background: "var(--bg-subtle)" }}>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>{label}</p>
              <p className="nums" style={{ fontSize: 18, fontWeight: 600, color }}>
                {Math.round((cnt / stats.total) * 100)}%
              </p>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6 }}>
          {Array.from({ length: 11 }, (_, i) => {
            const c = stats.values[String(i)] ?? 0;
            const h = Math.round((c / stats.total) * 100);
            return (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <span className="nums" style={{ fontSize: 12, color: "var(--text-muted)" }}>{c > 0 ? c : ""}</span>
                <div style={{ width: "100%", height: 72, display: "flex", alignItems: "flex-end" }}>
                  <div style={{ width: "100%", height: `${Math.max(h, 2)}%`, background: "var(--primary)", borderRadius: 3, opacity: c > 0 ? 1 : 0.15 }} />
                </div>
                <span className="nums" style={{ fontSize: 12, color: "var(--text-muted)" }}>{i}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* 数字：摘要四格 + 分桶直方图 */
  if (t === "number") {
    const ns = numberStats(stats);
    if (!ns) return <Empty />;
    return (
      <div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: "1rem" }}>
          {([
            ["有效作答", ns.count],
            ["平均", ns.avg],
            ["最小", ns.min],
            ["最大", ns.max],
          ] as [string, number][]).map(([label, val]) => (
            <div key={label} className="flex-1 rounded-md px-3 py-2 text-center" style={{ background: "var(--bg-subtle)", minWidth: 80 }}>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>{label}</p>
              <p className="nums" style={{ fontSize: 18, fontWeight: 600, color: "var(--primary)" }}>{val}</p>
            </div>
          ))}
        </div>
        <Histogram stats={stats} />
      </div>
    );
  }

  /* 填空：按条列表（同频次合并计数） */
  if (t === "text") {
    const list = Object.entries(stats.values).sort((a, b) => b[1] - a[1]).slice(0, 100);
    return (
      <div className="space-y-2">
        {list.map(([val, count]) => (
          <div
            key={val}
            className="flex items-start justify-between gap-3 rounded-md px-3 py-2 text-sm"
            style={{ background: "var(--bg-subtle)" }}
          >
            <span className="min-w-0 whitespace-pre-wrap break-words">{val}</span>
            {count > 1 && (
              <span className="nums flex-shrink-0 text-xs" style={{ color: "var(--text-muted)" }}>
                ×{count}
              </span>
            )}
          </div>
        ))}
        {Object.keys(stats.values).length > 100 && (
          <p className="pt-1 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            仅展示出现频次最高的前 100 条
          </p>
        )}
      </div>
    );
  }

  /* 日期：值 ≤12 种按日展示，更多按月汇总 */
  if (t === "date") {
    const keys = Object.keys(stats.values).sort();
    if (keys.length === 0) return <Empty />;
    if (keys.length <= 12) {
      return <BarList entries={keys.map((k) => [k, stats.values[k]] as [string, number])} total={stats.total} />;
    }
    const byMonth = new Map<string, number>();
    for (const [k, c] of Object.entries(stats.values)) {
      const m = k.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) ?? 0) + c);
    }
    return (
      <BarList
        entries={[...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([m, c]) => [m, c] as [string, number])}
        total={stats.total}
      />
    );
  }

  /* 选择/多选/判断：条形分布（定义顺序、含 0） */
  if (t === "choice" || t === "dropdown" || t === "limited_choice" || t === "multi" || t === "yesno") {
    return <BarList entries={barEntries(question, stats)} total={t === "multi" ? multiFreq(stats).total : stats.total} />;
  }

  /* 兜底：原样频次条 */
  return <BarList entries={Object.entries(stats.values).sort((a, b) => b[1] - a[1])} total={stats.total} />;
}

function Empty() {
  return (
    <p className="py-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>
      暂无回答
    </p>
  );
}

/** 标准横向条形列表：0 也占行，宽度用主色单色 */
function BarList({
  entries,
  total,
  labelSuffix = "",
}: {
  entries: Array<[string, number]>;
  total: number;
  labelSuffix?: string;
}) {
  if (entries.length === 0) return <Empty />;
  return (
    <div className="space-y-3">
      {entries.map(([val, count]) => {
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <div key={val}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="truncate font-medium mr-3">
                {val}
                {labelSuffix}
              </span>
              <span className="nums flex-shrink-0" style={{ color: "var(--text-secondary)" }}>
                {count} <span style={{ color: "var(--text-muted)" }}>({pct}%)</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-md" style={{ background: "var(--bg-subtle)" }}>
              <div
                className="h-full rounded-md transition-all duration-200"
                style={{
                  width: `${pct}%`,
                  background: count === 0 ? "transparent" : "var(--primary)",
                  opacity: 0.9,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** 数字题分桶直方图（最多 8 桶，等宽） */
function Histogram({ stats }: { stats: QStat }) {
  const nums: number[] = [];
  for (const [k, c] of Object.entries(stats.values)) {
    const n = Number(k);
    if (Number.isFinite(n)) for (let i = 0; i < Math.min(c, 2000); i++) nums.push(n);
  }
  if (nums.length === 0) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const BUCKETS = 8;
  const cols: Array<{ label: string; count: number }> = [];
  if (min === max) {
    cols.push({ label: String(min), count: nums.length });
  } else {
    const width = (max - min) / BUCKETS;
    const hits = new Array(BUCKETS).fill(0);
    for (const n of nums) {
      let idx = Math.floor((n - min) / width);
      if (idx >= BUCKETS) idx = BUCKETS - 1;
      hits[idx] += 1;
    }
    for (let i = 0; i < BUCKETS; i++) {
      if (hits[i] === 0 && BUCKETS > 4) continue;
      const lo = Math.round((min + width * i) * 100) / 100;
      const hi = Math.round((min + width * (i + 1)) * 100) / 100;
      cols.push({ label: lo === hi ? String(lo) : `${lo}~${hi}`, count: hits[i] });
    }
  }
  const peak = Math.max(...cols.map((c) => c.count));
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, marginTop: 4 }}>
      {cols.map((c) => {
        const h = Math.round((c.count / peak) * 100);
        return (
          <div key={c.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span className="nums" style={{ fontSize: 12, color: "var(--text-muted)" }}>{c.count}</span>
            <div style={{ width: "100%", height: 64, display: "flex", alignItems: "flex-end" }}>
              <div style={{ width: "100%", height: `${Math.max(h, 4)}%`, background: "var(--primary)", borderRadius: 3, opacity: 0.9 }} />
            </div>
            <span className="nums" style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{c.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** 表格单元格显示：多选的 JSON 串拆成顿号，其余原样 */
export function formatCellValue(qType: string, raw: string | undefined): string {
  if (raw === undefined || raw === "") return "";
  if (qType === "multi") {
    const arr = parseMulti(raw);
    if (arr) return arr.join("、");
  }
  return raw;
}
