"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { ContentJSON } from "@/components/editor";

// Editor nặng (TipTap) => chỉ tải ở client khi cần.
const RichEditor = dynamic(() => import("@/components/editor/RichEditor"), {
  ssr: false,
  loading: () => (
    <div className="rounded-lg p-4 min-h-[160px] text-[0.85rem]" style={{ background: "var(--st-03)", border: "1px solid var(--line)", color: "var(--ink-mute)" }}>
      Đang tải trình soạn thảo...
    </div>
  ),
});

/**
 * Ô soạn nội dung (mô tả khoá, nội dung bài học) bằng RichEditor kiểu Notion.
 * Giữ giao diện cũ: nhận/trả HTML (content_html). TipTap tự đọc HTML có sẵn khi mở.
 */
export type ContentFieldProps = {
  label?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  rows?: number;
  hint?: string;
};

export default function ContentField({ label, value, onChange, placeholder, rows = 10, hint }: ContentFieldProps) {
  // Chỉ nạp giá trị ban đầu một lần; sau đó editor là nguồn sự thật (tránh reset con trỏ khi gõ).
  const [initial] = useState(value);
  return (
    <div>
      {label && <label className="block mb-1.5 text-[0.8rem] font-semibold" style={{ color: "var(--st-70)" }}>{label}</label>}
      <RichEditor
        value={(initial || null) as unknown as ContentJSON | null}
        onChange={(_json, html) => onChange(html)}
        placeholder={placeholder || "Gõ / để chèn tiêu đề, danh sách, ảnh, bảng..."}
        uploadFolder="courses"
        minHeight={Math.max(160, rows * 22)}
      />
      {hint && <p className="mt-1 text-[0.74rem]" style={{ color: "var(--ink-mute)" }}>{hint}</p>}
    </div>
  );
}
