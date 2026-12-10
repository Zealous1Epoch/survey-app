"use client";

/** 数据页展示组件：概览卡片网格 + 单题统计明细（按题型精修） */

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

function topBar(q: StatQuestion, stats: QStat): { label: string; count: number; pct: number } | null {
  const den = stats.total;
  if (den <= 0) return null;
  const entries = barEntries(q, stats).filter(([, c]) => c > 0);
  if (entries.length === 0) return null;
  const [label, count] = entries.reduce((best, cur) => (cur[1] > best[1] ? cur : best));
  return { label, count, pct: Math.round((count / den) * 100) };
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

/** 概览卡片的每题一句话摘要 */
function summarize(q: StatQuestion): { big: string; unit?: string; sub: string } {
  const den = q.stats.total;
  switch (q.type) {
    case "rating": {
      const avg = ratingAvg(q.stats);
      return { big: avg === null ? "-" : String(avg), sub: `平均分 · 5 分制 · ${den} 人作答` };
    }
    case "nps": {
      const nps = npsStats(q.stats);
      if (!nps) return { big: "-", sub: "暂无回答" };
      const s = nps.score > 0 ? `+${nps.score}` : String(nps.score);
      return { big: s, sub: `净推荐值 · 推荐 ${nps.promo} / 贬损 ${nps.detr}` };
    }
    case "number": {
      const ns = numberStats(q.stats);
      if (!ns) return { big: "-", sub: "暂无回答" };
      return { big: String(ns.avg), sub: `平均 · 范围 ${ns.min} ~ ${ns.max}` };
    }
    case "text": {
      const kinds = Object.keys(q.stats.values).length;
      const first = Object.entries(q.stats.values).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      const sample = first.length > 18 ? first.slice(0, 18) + "…" : first;
      return { big: String(den), unit: "条", sub: sample ? `最常见："${sample}"` : "暂无回答" };
    }
    case "multi": {
      const freq = multiFreq(q.stats);
      const t = topBar({ ...q, type: "choice" }, freq);
      if (!t) return { big: "-", sub: "暂无回答" };
      return { big: `${t.pct}%`, sub: `${den} 人中 ${t.count} 人选「${t.label}」` };
    }
    case "date": {
      const keys = Object.keys(q.stats.values).sort();
      return { big: keys.length > 0 ? keys[0] : "-", sub: `最早日期 · 共 ${den} 份回答` };
    }
    default: {
      const t = topBar(q, q.stats);
      if (!t) return { big: "-", sub: "暂无回答" };
      return { big: `${t.pct}%`, sub: `${den} 人中 ${t.count} 人选「${t.label}」` };
    }
  }
}

/** 横向小条形组（概览卡片内嵌用） */
function MiniBars({ q, stats, limit = 3 }: { q: StatQuestion; stats: QStat; limit?: number }) {
  const entries = barEntries(q, stats).filter(([, c]) => c > 0).slice(0, limit);
  if (entries.length === 0) return null;
  const max = Math.max(...entries.map(([, c]) => c));
  return (
    <div className="mt-3 space-y-1.5">
      {entries.map(([label, count]) => (
        <div key={label} className="flex items-center gap-2">
          <span className="w-20 flex-shrink-0 truncate text-xs" style={{ color: "var(--text-secondary)" }} title={label}>
            {label}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-md" style={{ background: "var(--bg-subtle)" }}>
            <div
              className="h-full rounded-md"
              style={{ width: `${Math.max(Math.round((count / max) * 100), 6)}%`, background: "var(--primary)" }}
            />
          </div>
          <span className="nums w-8 flex-shrink-0 text-right text-xs" style={{ color: "var(--text-muted)" }}>
            {count}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 概览模式：每题一张摘要卡，点击跳逐题明细 */
export function OverviewGrid({
  questions,
  onOpen,
}: {
  questions: StatQuestion[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {questions.map((q, i) => {
        const s = summarize(q);
        const showBars =
          (q.type === "choice" || q.type === "dropdown" || q.type === "limited_choice" || q.type === "multi" || q.type === "yesno") &&
          q.stats.total > 0;
        return (
          <button
            key={q.id}
            onClick={() => onOpen(q.id)}
            className="card text-left transition-colors"
            style={{ padding: "1.1rem 1.25rem" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "var(--primary)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="nums rounded-md px-1.5 py-0.5 text-[11px]"
                style={{ background: "var(--bg-subtle)", color: "var(--text-muted)" }}
              >
                {i + 1}
              </span>
              <span className="truncate text-sm font-medium">{q.title}</span>
              <span
                className="ml-auto flex-shrink-0 rounded-md px-1.5 py-0.5 text-[11px]"
                style={{ background: "var(--bg-subtle)", color: "var(--text-muted)" }}
              >
                {typeLabel(q.type)}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="nums text-3xl font-bold" style={{ color: "var(--primary)", letterSpacing: "-0.02em" }}>
                {s.big}
              </span>
              {s.unit && (
                <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  {s.unit}
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-xs" style={{ color: "var(--text-muted)" }} title={s.sub}>
              {s.sub}
            </p>
            {showBars && <MiniBars q={q} stats={q.stats} />}
          </button>
        );
      })}
    </div>
  );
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
