/**
 * Render + xử lý nội dung TipTap JSON (dùng chung server/client/script, không phụ thuộc DOM).
 *
 *   renderContentHtml(json)   -> HTML string (heading có id cho mục lục, link đã lọc giao thức)
 *   prepareContent(json)      -> { json, html, text, readTime } dùng khi lưu vào DB
 *   extractHeadings(json)     -> mục lục H2/H3
 *   contentToText(json)       -> plain text
 */
import type { JSONContent } from "@tiptap/core";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { getContentExtensions } from "./extensions";

export type ContentJSON = JSONContent;

export type Heading = {
  id: string;
  text: string;
  level: 2 | 3;
};

let extensionsCache: ReturnType<typeof getContentExtensions> | null = null;
function extensions() {
  if (!extensionsCache) extensionsCache = getContentExtensions();
  return extensionsCache;
}

/** Slug tiếng Việt: thường, bỏ dấu, gạch nối. Giữ nguyên thuật toán cũ để anchor cũ không đổi. */
export function slugify(text: string, fallback = "section"): string {
  const cleaned = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return cleaned || fallback;
}

/** Thay em dash / mũi tên unicode trong text hiển thị. */
export function normalizeDashes(s: string): string {
  return s.replace(/\s*—\s*/g, " - ").replace(/→/g, "->").replace(/–/g, "-");
}

export function isEmptyDoc(json: ContentJSON | null | undefined): boolean {
  if (!json || !Array.isArray(json.content) || json.content.length === 0) return true;
  return contentToText(json).trim().length === 0 && !JSON.stringify(json).match(/"type":"(image|youtube|video|table|ctaButton)"/);
}

export function nodeText(node: ContentJSON | null | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text || "";
  if (node.type === "hardBreak") return "\n";
  return (node.content || []).map(nodeText).join("");
}

const BLOCK_SEPARATED = new Set([
  "paragraph", "heading", "blockquote", "listItem", "taskItem", "codeBlock", "tableRow", "callout", "image", "ctaButton",
]);

/** Plain text (mỗi block một dòng). */
export function contentToText(json: ContentJSON | null | undefined): string {
  if (!json) return "";
  const out: string[] = [];
  const walk = (n: ContentJSON) => {
    if (n.type === "text") {
      out.push(n.text || "");
      return;
    }
    if (n.type === "hardBreak") {
      out.push("\n");
      return;
    }
    if (n.type === "tableCell" || n.type === "tableHeader") {
      (n.content || []).forEach(walk);
      out.push(" | ");
      return;
    }
    if (n.type === "image" && n.attrs?.caption) out.push(String(n.attrs.caption));
    if (n.type === "ctaButton" && n.attrs?.label) out.push(String(n.attrs.label));
    (n.content || []).forEach(walk);
    if (n.type && BLOCK_SEPARATED.has(n.type)) out.push("\n");
  };
  walk(json);
  return out.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Gán id (anchor) cho heading theo thứ tự xuất hiện - giống thuật toán extractHeadings. Trả bản sao mới. */
export function withHeadingIds(json: ContentJSON): ContentJSON {
  const seen = new Map<string, number>();
  const walk = (n: ContentJSON): ContentJSON => {
    const copy: ContentJSON = { ...n };
    if (n.type === "heading") {
      let id = slugify(nodeText(n).trim());
      const count = seen.get(id) || 0;
      seen.set(id, count + 1);
      if (count > 0) id = `${id}-${count + 1}`;
      copy.attrs = { ...(n.attrs || {}), id };
    }
    if (Array.isArray(n.content)) copy.content = n.content.map(walk);
    return copy;
  };
  return walk(json);
}

export function extractHeadings(json: ContentJSON | null | undefined): Heading[] {
  if (!json || !Array.isArray(json.content)) return [];
  const withIds = withHeadingIds(json);
  const out: Heading[] = [];
  const walk = (n: ContentJSON) => {
    if (n.type === "heading") {
      const level = Number(n.attrs?.level);
      const text = nodeText(n).trim();
      if (text && (level === 2 || level === 3)) out.push({ id: String(n.attrs?.id), text, level });
      return;
    }
    (n.content || []).forEach(walk);
  };
  walk(withIds);
  return out;
}

const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#|\?)/i;
const SAFE_SRC = /^(https?:\/\/|\/(?!\/))/i;

function cleanHref(href: unknown): string | null {
  const s = String(href || "").trim();
  if (!s) return null;
  return SAFE_HREF.test(s) ? s : null;
}

/** Lọc URL nguy hiểm (javascript:, data:...) + node không hợp lệ. Trả bản sao. */
export function sanitizeContent(json: ContentJSON): ContentJSON {
  const walk = (n: ContentJSON): ContentJSON | null => {
    const copy: ContentJSON = { ...n };
    if (n.marks) {
      copy.marks = n.marks
        .map((m) => {
          if (m.type !== "link") return m;
          const href = cleanHref(m.attrs?.href);
          return href ? { ...m, attrs: { ...(m.attrs || {}), href } } : null;
        })
        .filter(Boolean) as ContentJSON["marks"];
    }
    if (n.type === "image" || n.type === "video") {
      const src = String(n.attrs?.src || "");
      if (!SAFE_SRC.test(src)) return null;
      if (n.type === "video" && n.attrs?.poster && !SAFE_SRC.test(String(n.attrs.poster))) {
        copy.attrs = { ...(n.attrs || {}), poster: null };
      }
    }
    if (n.type === "youtube" && !/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(String(n.attrs?.src || ""))) {
      return null;
    }
    if (n.type === "ctaButton") {
      copy.attrs = { ...(n.attrs || {}), href: cleanHref(n.attrs?.href) || "/" };
    }
    if (Array.isArray(n.content)) copy.content = n.content.map(walk).filter(Boolean) as ContentJSON[];
    return copy;
  };
  return walk(json) || { type: "doc", content: [] };
}

/** Thay em dash / mũi tên trong mọi text node + attr hiển thị. */
export function normalizeContentText(json: ContentJSON): ContentJSON {
  const walk = (n: ContentJSON): ContentJSON => {
    const copy: ContentJSON = { ...n };
    if (n.type === "text" && typeof n.text === "string") copy.text = normalizeDashes(n.text);
    if (n.attrs) {
      const attrs: Record<string, any> = { ...n.attrs };
      for (const k of ["caption", "credit", "alt", "label"]) {
        if (typeof attrs[k] === "string") attrs[k] = normalizeDashes(attrs[k]);
      }
      copy.attrs = attrs;
    }
    if (Array.isArray(n.content)) copy.content = n.content.map(walk);
    return copy;
  };
  return walk(json);
}

/** JSON -> HTML string. Heading được gán id, URL được lọc. Không ném lỗi: trả "" nếu JSON hỏng. */
export function renderContentHtml(json: ContentJSON | null | undefined): string {
  if (!json || json.type !== "doc") return "";
  try {
    const doc = withHeadingIds(sanitizeContent(json));
    return renderToHTMLString({ extensions: extensions(), content: doc });
  } catch (err) {
    console.error("[renderContentHtml] failed:", err);
    return "";
  }
}

export function estimateReadTime(text: string, wpm = 220): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / wpm));
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Chuẩn bị nội dung để lưu DB: chuẩn hoá chữ, lọc URL, gán id heading, render HTML + text. */
export function prepareContent(input: ContentJSON | null | undefined, opts: { normalize?: boolean } = {}) {
  if (!input || input.type !== "doc") {
    return { json: null as ContentJSON | null, html: "", text: "", readTime: 1 };
  }
  let json = sanitizeContent(input);
  if (opts.normalize !== false) json = normalizeContentText(json);
  json = withHeadingIds(json);
  const html = renderContentHtml(json);
  const text = contentToText(json);
  return { json, html, text, readTime: estimateReadTime(text) };
}

// ── FAQ (schema.org FAQPage) ──
export type FAQ = { question: string; answer: string };

/** Heading H2/H3 kết thúc bằng "?" + tối đa 3 đoạn sau đó = 1 cặp hỏi đáp. */
export function extractFAQs(json: ContentJSON | null | undefined): FAQ[] {
  const nodes = json?.content;
  if (!Array.isArray(nodes)) return [];
  const faqs: FAQ[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.type !== "heading" || (n.attrs?.level !== 2 && n.attrs?.level !== 3)) continue;
    const q = nodeText(n).trim();
    if (!q.endsWith("?")) continue;
    const parts: string[] = [];
    for (let j = i + 1; j < nodes.length; j++) {
      const next = nodes[j];
      if (next.type === "heading") break;
      if (next.type !== "paragraph" && next.type !== "blockquote") continue;
      const t = nodeText(next).trim();
      if (t) parts.push(t);
      if (parts.length >= 3) break;
    }
    if (parts.length === 0) continue;
    faqs.push({ question: q, answer: parts.join(" ").slice(0, 1000) });
  }
  return faqs;
}

export function buildFAQPageSchema(faqs: FAQ[]) {
  if (faqs.length < 2) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}
