"use client";

import { useRef, useState } from "react";

export interface SurveyOptionsValue {
  answer_mode: "one_by_one" | "all";
  finish_type: "text" | "image" | "link";
  finish_text: string;
  finish_image: string;
  redirect_url: string;
  title_font_size: number;
}

export const DEFAULT_SURVEY_OPTIONS: SurveyOptionsValue = {
  answer_mode: "one_by_one",
  finish_type: "text",
  finish_text: "",
  finish_image: "",
  redirect_url: "",
  title_font_size: 22,
};

// 与服务端 TITLE_FONT_SIZE_MIN/MAX 保持一致
const FONT_MIN = 16;
const FONT_MAX = 40;
const FONT_DEFAULT = 22;

/** 单选 chip 组：选中项描边高亮（kami 风：只变边框色，不漂浮） */
function ChipGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className="text-sm"
            style={{
              padding: "8px 14px",
              borderRadius: "var(--radius-sm)",
              border: `1px solid ${active ? "var(--primary)" : "var(--border)"}`,
              background: active ? "var(--primary-light)" : "var(--bg-card)",
              color: active ? "var(--primary)" : "var(--text-secondary)",
              fontWeight: active ? 600 : 400,
              cursor: "pointer",
              transition: "border-color var(--motion-fast) var(--ease-standard)",
            }}
            title={opt.hint}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** 登记表选项：答题模式 + 提交后页（文案/图片/跳转链接三选一） */
export default function SurveyOptions({
  value,
  onChange,
}: {
  value: SurveyOptionsValue;
  onChange: (patch: Partial<SurveyOptionsValue>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const handleUpload = async (file: File) => {
    setUploading(true);
    setUploadError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/survey-admin/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok && data.url) onChange({ finish_image: data.url });
      else setUploadError(data.error || "图片上传失败，请重试");
    } catch {
      setUploadError("图片上传失败，请检查网络后重试");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card space-y-5">
      <h3 className="text-sm font-semibold tracking-wide uppercase" style={{ color: "var(--text-secondary)" }}>
        答题设置
      </h3>

      <div>
        <label className="mb-1.5 block text-sm font-medium">答题方式</label>
        <ChipGroup
          value={value.answer_mode}
          onChange={(v) => onChange({ answer_mode: v })}
          options={[
            { value: "one_by_one", label: "逐题作答", hint: "每屏一题，选完自动跳下一题" },
            { value: "all", label: "一屏全部", hint: "所有题在同一页滚动作答" },
          ]}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label className="text-sm font-medium">标题字号</label>
          <span className="nums text-sm" style={{ color: "var(--primary)", fontWeight: 600 }}>
            {value.title_font_size}px
            {value.title_font_size !== FONT_DEFAULT && (
              <button
                type="button"
                onClick={() => onChange({ title_font_size: FONT_DEFAULT })}
                className="text-xs"
                style={{ marginLeft: 10, color: "var(--text-muted)", textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer", fontWeight: 400 }}
              >
                恢复默认
              </button>
            )}
          </span>
        </div>
        <input
          type="range"
          min={FONT_MIN}
          max={FONT_MAX}
          step={1}
          value={value.title_font_size}
          onChange={(e) => onChange({ title_font_size: Number(e.target.value) })}
          className="w-full"
          style={{ accentColor: "var(--primary)", cursor: "pointer" }}
          aria-label="答题页标题字号"
        />
        <div className="nums mt-1 flex justify-between text-xs" style={{ color: "var(--text-muted)" }}>
          <span>{FONT_MIN}</span>
          <span>答题页顶部标题的显示大小</span>
          <span>{FONT_MAX}</span>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-sm font-medium">提交后页面</label>
        <ChipGroup
          value={value.finish_type}
          onChange={(v) => onChange({ finish_type: v })}
          options={[
            { value: "text", label: "显示文案" },
            { value: "image", label: "显示图片" },
            { value: "link", label: "跳转链接" },
          ]}
        />

        {value.finish_type === "text" && (
          <div style={{ marginTop: 12 }}>
            <textarea
              value={value.finish_text}
              onChange={(e) => onChange({ finish_text: e.target.value })}
              rows={4}
              className="textarea-field"
            />
          </div>
        )}

        {value.finish_type === "image" && (
          <div style={{ marginTop: 12 }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
                e.target.value = "";
              }}
            />
            {value.finish_image ? (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={value.finish_image}
                  alt="提交后页图片"
                  style={{
                    maxWidth: "100%",
                    maxHeight: 240,
                    objectFit: "contain",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border)",
                    display: "block",
                    marginBottom: 8,
                  }}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn-secondary text-sm py-1.5 px-3" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    {uploading ? "上传中..." : "更换图片"}
                  </button>
                  <button type="button" className="btn-secondary text-sm py-1.5 px-3" onClick={() => onChange({ finish_image: "" })}>
                    移除
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn-secondary text-sm py-2 px-4" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? "上传中..." : "上传图片"}
              </button>
            )}
            {uploadError && (
              <p className="text-xs" style={{ marginTop: 6, color: "var(--accent)" }}>{uploadError}</p>
            )}
          </div>
        )}

        {value.finish_type === "link" && (
          <div style={{ marginTop: 12 }}>
            <input
              type="text"
              value={value.redirect_url}
              onChange={(e) => onChange({ redirect_url: e.target.value })}
              className="input-field"
            />
          </div>
        )}
      </div>
    </div>
  );
}
