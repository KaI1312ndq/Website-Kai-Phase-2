"use client";

import { useState } from "react";

/**
 * Ô soạn nội dung (mô tả khoá, nội dung bài học).
 * Hiện là textarea: nhận HTML hoặc văn bản thường / markdown nhẹ (## tiêu đề, - gạch đầu dòng, **đậm**).
 * Server chuẩn hoá thành content_html khi lưu. Sau này thay bằng RichEditor, giữ nguyên props.
 */
export type ContentFieldProps = {
  label?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  rows?: number;
  hint?: string;
};

function previewHtml(v: string): string {
  if (/<[a-z][\s\S]*>/i.test(v)) return v;
  // Xem trước gần đúng cho văn bản thường; bản chính xác do server chuẩn hoá.
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`); list = []; } };
  for (const raw of v.split("\n")) {
    const line = raw.trim();
    if (/^[-*]\s+/.test(line)) { list.push(line.replace(/^[-*]\s+/, "")); continue; }
    flush();
    if (!line) continue;
    if (line.startsWith("### ")) out.push(`<h3>${inline(line.slice(4))}</h3>`);
    else if (line.startsWith("## ")) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  flush();
  return out.join("");
}

export default function ContentField({ label, value, onChange, placeholder, rows = 10, hint }: ContentFieldProps) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-1.5">
        {label ? <label className="text-[0.8rem] font-semibold" style={{ color: "var(--st-70)" }}>{label}</label> : <span />}
        <div className="flex items-center gap-1">
          {(["edit", "preview"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className="px-2 py-0.5 rounded text-[0.72rem] font-semibold"
              style={{ background: mode === m ? "rgba(20,110,245,0.18)" : "transparent", color: mode === m ? "#7ee2ff" : "var(--st-55)", border: "1px solid var(--st-08)" }}
            >
              {m === "edit" ? "Soạn" : "Xem trước"}
            </button>
          ))}
        </div>
      </div>
      {mode === "edit" ? (
        <textarea
          className="input-dark w-full font-mono text-[0.85rem] leading-[1.6]"
          rows={rows}
          value={value}
          placeholder={placeholder || "Viết nội dung. Hỗ trợ HTML hoặc: ## Tiêu đề, - gạch đầu dòng, **chữ đậm**"}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="prose-ndq rounded-lg p-4 min-h-[120px]" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}
          dangerouslySetInnerHTML={{ __html: previewHtml(value) || "<p>Chưa có nội dung.</p>" }} />
      )}
      {hint && <p className="mt-1 text-[0.74rem]" style={{ color: "var(--ink-mute)" }}>{hint}</p>}
    </div>
  );
}
