"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import QuestionEditor from "@/components/question-editor";
import SurveyOptions, { DEFAULT_SURVEY_OPTIONS, type SurveyOptionsValue } from "@/components/survey-options";
import type { QuestionData } from "@/lib/db/questions";

export default function EditSurveyPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState<SurveyOptionsValue>(DEFAULT_SURVEY_OPTIONS);
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    fetch(`/api/survey-admin/surveys/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => {
        setTitle(data.title);
        setDescription(data.description ?? "");
        setOptions({
          answer_mode: data.answer_mode === "all" ? "all" : "one_by_one",
          // 旧问卷回填：设过跳转地址且没写文案的，按旧行为视为「跳转链接」
          finish_type: (data.finish_type === "image" || data.finish_type === "link")
            ? data.finish_type
            : (!data.finish_text && data.redirect_url ? "link" : "text"),
          finish_text: data.finish_text ?? "",
          finish_image: data.finish_image ?? "",
          redirect_url: data.redirect_url ?? "",
          title_font_size: Number(data.title_font_size) || DEFAULT_SURVEY_OPTIONS.title_font_size,
        });
        // 回填 id 供服务端 diff 定位存量题目；缺 id 会被当成新题重建
        setQuestions(
          data.questions.map((q: { id: string; type: string; title: string; options: string[] | { min?: number; max?: number }; required: boolean; image_url?: string; order: number }) => ({
            id: q.id,
            type: q.type,
            title: q.title,
            options: q.options,
            required: q.required,
            image_url: q.image_url ?? "",
            order: q.order,
          }))
        );
      })
      .catch(() => setLoadError("登记表加载失败，请刷新重试"))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("标题不能为空");
      return;
    }
    setSaving(true);
    setError("");

    const res = await fetch(`/api/survey-admin/surveys/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description,
        title_font_size: options.title_font_size,
        answer_mode: options.answer_mode,
        finish_type: options.finish_type,
        finish_text: options.finish_text,
        finish_image: options.finish_image,
        redirect_url: options.finish_type === "link" ? options.redirect_url : "",
        questions: questions.map((q) => ({
          ...q,
          title: q.title.trim(),
          options: Array.isArray(q.options)
            ? q.options.filter((o) => o.trim())
            : (q.options ?? []),
        })),
      }),
    });

    if (res.ok) {
      router.push(`/admin/surveys/${id}`);
    } else {
      const data = await res.json();
      setError(data.error ?? "保存失败");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="space-y-4">
          <div className="card animate-pulse" style={{ height: 200 }} />
          <div className="card animate-pulse" style={{ height: 300 }} />
        </div>
      </div>
    );
  }

  if (loadError) {
    // 加载失败时禁止编辑保存——此时 questions 为空，保存会误删全部题目
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card" style={{ textAlign: "center" }}>
          <p className="mb-4 text-sm" style={{ color: "var(--accent)" }}>{loadError}</p>
          <button onClick={() => window.location.reload()} className="btn-secondary text-sm">重新加载</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-8">
        <a
          href={`/admin/surveys/${id}`}
          className="inline-flex items-center gap-1 text-sm transition-colors hover:underline"
          style={{ color: "var(--text-secondary)", textUnderlineOffset: "3px" }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M9 3L5 7l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          返回
        </a>
        <h1 className="mt-2 text-3xl font-bold tracking-tight" style={{ letterSpacing: "-0.02em" }}>
          编辑登记表
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="card space-y-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium">登记表标题 <span style={{ color: "var(--accent)" }}>*</span></label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">说明</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="textarea-field"
            />
          </div>
        </div>

        <SurveyOptions value={options} onChange={(patch) => setOptions((prev) => ({ ...prev, ...patch }))} />

        <div className="card">
          <QuestionEditor questions={questions} onChange={setQuestions} />
        </div>

        {error && (
          <div className="rounded-md px-4 py-3 text-sm" style={{ background: "var(--accent-light)", color: "var(--accent)" }}>
            {error}
          </div>
        )}

        <button type="submit" disabled={saving} className="btn-primary w-full py-3 text-base">
          {saving ? "保存中..." : "保存修改"}
        </button>
      </form>
    </div>
  );
}