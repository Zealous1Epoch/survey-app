"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import SubmissionDrawer from "@/components/submission-drawer";
import { formatCellValue } from "@/lib/question-display";

interface QuestionInfo {
  id: string;
  title: string;
  type: string;
  /** 选项数组或 number 题范围对象，编辑答卷抽屉透传给 AnswerInput 用 */
  options: unknown;
}

interface SubmissionRow {
  submission_id: string;
  submitted_at: string;
  answers: Record<string, string>;
}

const PAGE_SIZE = 20;

async function check(res: Response) {
  if (res.status === 401) throw new Error("登录已失效，请重新登录");
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? `请求失败（${res.status}）`);
  }
  return res.json();
}

export default function SurveyDataPage() {
  const { id } = useParams<{ id: string }>();
  const [questions, setQuestions] = useState<QuestionInfo[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [allTotal, setAllTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [surveyTitle, setSurveyTitle] = useState("");
  const [me, setMe] = useState<{ username: string; role: string } | null>(null);
  const [viewSub, setViewSub] = useState<SubmissionRow | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);
  // 搜索：query 是输入框即时值，q 是防抖后的生效值；scope 为 "all" 或题目 id
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("all");
  const isSuper = me?.role === "super_admin";
  const isFiltering = q.length > 0;

  const loadSubmissions = useCallback(
    async (p: number) => {
      const sp = new URLSearchParams({ page: String(p), page_size: String(PAGE_SIZE) });
      if (q) {
        sp.set("q", q);
        if (scope !== "all") sp.set("field", scope);
      }
      const data = await check(
        await fetch(`/api/survey-admin/surveys/${id}/responses?${sp.toString()}`)
      );
      setSubmissions(data.submissions ?? []);
      setTotal(data.total ?? 0);
      setAllTotal(data.total_all ?? data.total ?? 0);
    },
    [id, q, scope]
  );

  // 挂载：加载问卷结构（回答列表由下方 page effect 触发）
  useEffect(() => {
    fetch("/api/survey-admin/me")
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
    (async () => {
      try {
        const survey = await check(await fetch(`/api/survey-admin/surveys/${id}`));
        setSurveyTitle(survey.title);
        setQuestions(survey.questions ?? []);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "加载失败");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // 输入防抖 300ms 后才真正发起搜索
  useEffect(() => {
    const t = setTimeout(() => {
      const next = query.trim().slice(0, 100);
      setQ((prev) => (prev === next ? prev : next));
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  // 搜索条件一变就回到第一页
  useEffect(() => {
    setPage(1);
  }, [q, scope]);

  // 翻页时重新拉取
  useEffect(() => {
    loadSubmissions(page).catch((e) => setLoadError(e instanceof Error ? e.message : "加载失败"));
  }, [loadSubmissions, page]);

  useEffect(() => {
    setSelected(new Set());
  }, [page, q, scope]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selected.size > 0 && selected.size < submissions.length;
    }
  }, [selected, submissions.length]);

  const handleExport = () => {
    window.open(`/api/survey-admin/surveys/${id}/export`, "_blank");
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    if (!confirm("确定删除这条回答？")) return;
    try {
      const res = await fetch(
        `/api/survey-admin/surveys/${id}/responses?submission_id=${submissionId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        alert("删除失败，请刷新后重试");
        return;
      }
      setSelected((prev) => {
        if (!prev.has(submissionId)) return prev;
        const next = new Set(prev);
        next.delete(submissionId);
        return next;
      });
      if (submissions.length === 1 && page > 1) {
        // 删掉本页最后一条 → 回退一页（page 变化会自动重新拉取）
        setPage((p) => p - 1);
      } else {
        await loadSubmissions(page);
      }
    } catch {
      alert("网络错误，删除失败");
    }
  };

  const handleClearAll = async () => {
    if (!confirm("确定清空该登记表的所有回答？此操作不可恢复。")) return;
    try {
      const res = await fetch(`/api/survey-admin/surveys/${id}/responses`, { method: "DELETE" });
      if (!res.ok) {
        alert("清空失败，请刷新后重试");
        return;
      }
      if (page !== 1) {
        setPage(1);
      } else {
        await loadSubmissions(1);
      }
    } catch {
      alert("网络错误，清空失败");
    }
  };

  const toggleOne = (sid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(sid)) next.delete(sid);
      else next.add(sid);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((prev) =>
      submissions.length > 0 && submissions.every((s) => prev.has(s.submission_id))
        ? new Set()
        : new Set(submissions.map((s) => s.submission_id))
    );
  };

  const handleBatchDelete = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!confirm('确定删除选中的' + ids.length + '条回答？此操作不可恢复。')) return;
    try {
      const res = await fetch(
        `/api/survey-admin/surveys/${id}/responses?submission_ids=${encodeURIComponent(ids.join(","))}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        alert('删除失败，请刷新后重试');
        return;
      }
      setSelected(new Set());
      if (submissions.length === ids.length && page > 1) {
        setPage((p) => p - 1);
      } else {
        await loadSubmissions(page);
      }
    } catch {
      alert('网络错误，删除失败');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="card animate-pulse" style={{ height: 160 }} />
        <div className="card animate-pulse" style={{ height: 300 }} />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-sm transition-colors hover:underline"
          style={{ color: "var(--text-secondary)", textUnderlineOffset: "3px" }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M9 3L5 7l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          返回列表
        </Link>
        <div className="mt-3 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ letterSpacing: "-0.02em" }}>
              {surveyTitle}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/surveys/${id}/qrcode`} className="btn-secondary text-xs sm:text-sm px-3 sm:px-4 py-2" style={{ borderColor: "var(--accent-green)", color: "var(--accent-green)" }}>
              二维码
            </Link>
            <button onClick={handleExport} className="btn-primary text-xs sm:text-sm px-3 sm:px-4 py-2">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="mr-1 sm:mr-1.5">
                <path d="M7 2v7M4 6l3 3 3-3M2 10v1.5a.5.5 0 00.5.5h9a.5.5 0 00.5-.5V10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              导出 Excel
            </button>
            {selected.size > 0 && (
              <button onClick={handleBatchDelete} className="btn-danger text-xs sm:text-sm px-3 sm:px-4">
                删除所选（{selected.size}）
              </button>
            )}
            {allTotal > 0 && (
              <button onClick={handleClearAll} className="btn-danger text-xs sm:text-sm px-3 sm:px-4">
                清空回答
              </button>
            )}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="card mb-6 text-sm" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>
          {loadError}
        </div>
      )}

      {questions.length === 0 ? (
        <div className="card py-16 text-center" style={{ background: "var(--bg-subtle)", border: "1px dashed var(--border)" }}>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>该登记表没有题目</p>
        </div>
      ) : (
        // Pivot table: one row per person
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {/* Toolbar: 搜索范围 + 关键词 */}
          <div style={{ padding: "1.1rem 1.5rem", borderBottom: "1px solid var(--border-light)" }}>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              <div className="flex items-center gap-2">
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  className="select-field flex-shrink-0"
                  aria-label="搜索范围"
                >
                  <option value="all">全部字段</option>
                  {questions.map((qq) => (
                    <option key={qq.id} value={qq.id}>
                      {qq.title.length > 10 ? qq.title.slice(0, 10) + "…" : qq.title}
                    </option>
                  ))}
                </select>
                <div className="relative w-full sm:w-72">
                  <svg
                    width="14" height="14" viewBox="0 0 14 14" fill="none"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <circle cx="6" cy="6" r="4.25" stroke="currentColor" strokeWidth="1.4"/>
                    <path d="M9.5 9.5L12 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
                  </svg>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="input-field w-full"
                    style={{ padding: "0.55rem 2rem 0.55rem 2.1rem" }}
                    placeholder="搜索回答"
                    aria-label="搜索回答"
                  />
                  {query && (
                    <button
                      onClick={() => setQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-xs transition-colors"
                      style={{ color: "var(--text-muted)", background: "var(--bg-subtle)" }}
                      aria-label="清空搜索"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {submissions.length === 0 ? (
            isFiltering ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>没有匹配的记录</p>
                <p className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                  换个关键词试试，或
                  <button
                    onClick={() => { setQuery(""); setScope("all"); }}
                    className="mx-0.5 underline"
                    style={{ color: "var(--primary)", textUnderlineOffset: "2px" }}
                  >
                    清除筛选
                  </button>
                  看全部回答
                </p>
              </div>
            ) : (
              <div className="px-6 py-16 text-center">
                <p className="text-4xl mb-3">&#128203;</p>
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>暂无回答数据</p>
              </div>
            )
          ) : (
            <div className="overflow-x-auto" style={{ WebkitOverflowScrolling: "touch" }}>
              <table className="w-full text-center text-xs sm:text-sm">
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border)" }}>
                    <th className="w-10 px-2 sm:px-3 py-3 text-xs font-medium sticky left-0 z-10" style={{ background: "var(--bg-card)" }}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={submissions.length > 0 && submissions.every((s) => selected.has(s.submission_id))}
                        onChange={toggleAll}
                        className="cursor-pointer align-middle"
                        style={{ accentColor: "var(--primary)" }}
                        aria-label="选择全部"
                      />
                    </th>
                    <th
                      className="px-3 sm:px-5 py-3 text-xs font-medium sticky left-10 z-10"
                      style={{ color: "var(--text-muted)", background: "var(--bg-card)" }}
                    >
                      #
                    </th>
                    {questions.map((q) => (
                      <th
                        key={q.id}
                        className="px-2 sm:px-4 py-3 text-xs font-medium whitespace-nowrap"
                        style={{ color: "var(--text-muted)", minWidth: 100 }}
                      >
                        {q.title.length > 8 ? q.title.slice(0, 8) + "..." : q.title}
                      </th>
                    ))}
                    <th className="px-2 sm:px-4 py-3 text-xs font-medium whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      提交时间
                    </th>
                    <th className="px-2 sm:px-4 py-3 text-xs font-medium whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((sub, i) => (
                    <tr
                      key={sub.submission_id}
                      onClick={() => setViewSub(sub)}
                      className="animate-in group transition-colors hover:bg-[color:var(--bg-subtle)]"
                      style={{
                        borderBottom: "1px solid var(--border-light)",
                        animationDelay: `${i * 0.02}s`,
                        cursor: "pointer",
                      }}
                    >
                      <td className="w-10 px-2 sm:px-3 py-3 sticky left-0 z-10 bg-[color:var(--bg-card)] group-hover:bg-[color:var(--bg-subtle)] transition-colors" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.has(sub.submission_id)}
                          onChange={() => toggleOne(sub.submission_id)}
                          className="cursor-pointer align-middle"
                          style={{ accentColor: "var(--primary)" }}
                          aria-label="选择该行"
                        />
                      </td>
                      <td
                        className="nums px-3 sm:px-5 py-3 font-medium sticky left-10 z-10 bg-[color:var(--bg-card)] group-hover:bg-[color:var(--bg-subtle)] transition-colors"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {(page - 1) * PAGE_SIZE + i + 1}
                      </td>
                      {questions.map((q) => {
                        const disp = formatCellValue(q.type, sub.answers[q.id]);
                        return (
                          <td
                            key={q.id}
                            className="px-2 sm:px-4 py-3 whitespace-nowrap"
                            title={disp.length > 40 ? disp : undefined}
                          >
                            {disp ? (
                              disp.length > 40 ? disp.slice(0, 40) + "…" : disp
                            ) : (
                              <span style={{ color: "var(--text-muted)" }}>-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="nums px-2 sm:px-4 py-3 whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>
                        {new Date(sub.submitted_at).toLocaleString("zh-CN", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-2 sm:px-4 py-3 whitespace-nowrap">
                        <button
                          onClick={(e) => { e.stopPropagation(); setViewSub(sub); }}
                          className="mr-3 text-xs transition-colors text-[color:var(--text-muted)] hover:text-[color:var(--primary)]"
                        >
                          查看
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeleteSubmission(sub.submission_id); }}
                          className="text-xs transition-colors text-[color:var(--text-muted)] hover:text-[color:var(--accent)]"
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {total > PAGE_SIZE && (
            <div
              className="flex items-center justify-between px-4 sm:px-5 py-3"
              style={{ borderTop: "1px solid var(--border-light)" }}
            >
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-30"
              >
                上一页
              </button>
              <p className="nums text-xs" style={{ color: "var(--text-secondary)" }}>
                第 {page} / {totalPages} 页 · 共 {total} 人
              </p>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-30"
              >
                下一页
              </button>
            </div>
          )}
        </div>
      )}

      {viewSub && (
        <SubmissionDrawer
          surveyId={id}
          questions={questions}
          submission={viewSub}
          canEdit={isSuper}
          onClose={() => setViewSub(null)}
          onSaved={() => {
            // 答案变了，列表重拉一遍
            loadSubmissions(page).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
