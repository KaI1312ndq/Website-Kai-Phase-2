// Xử lý HTML nội dung khoá học / bài học.
// Nội dung do admin soạn (textarea hiện tại, sau này RichEditor TipTap). Vẫn lọc thẻ/thuộc tính nguy hiểm
// trước khi render bằng dangerouslySetInnerHTML.

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inlineMd(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2">$1</a>');
}

/**
 * Nếu chuỗi chưa có thẻ HTML -> coi là văn bản thường / markdown đơn giản và đổi sang HTML:
 * "# ", "## ", "### " tiêu đề; "- " hoặc "* " danh sách; "1. " danh sách số; "> " trích dẫn; đoạn cách nhau dòng trống.
 * Nếu đã là HTML thì giữ nguyên.
 */
export function textToHtml(input: string): string {
  const src = (input || "").replace(/\r\n/g, "\n").trim();
  if (!src) return "";
  if (/<\/?(p|h[1-6]|ul|ol|li|div|br|strong|em|a|img|blockquote|table|figure|iframe|pre|code)\b/i.test(src)) return src;

  const blocks = src.split(/\n{2,}/);
  const out: string[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
      out.push("<ul>" + lines.map((l) => `<li>${inlineMd(l.replace(/^\s*[-*]\s+/, ""))}</li>`).join("") + "</ul>");
      continue;
    }
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      out.push("<ol>" + lines.map((l) => `<li>${inlineMd(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("") + "</ol>");
      continue;
    }
    if (lines.length === 1) {
      const h = lines[0].match(/^(#{1,3})\s+(.*)$/);
      if (h) {
        const level = h[1].length + 1; // # -> h2 (h1 dành cho tiêu đề trang)
        out.push(`<h${level}>${inlineMd(h[2])}</h${level}>`);
        continue;
      }
    }
    if (lines.every((l) => l.startsWith(">"))) {
      out.push(`<blockquote><p>${lines.map((l) => inlineMd(l.replace(/^>\s?/, ""))).join("<br/>")}</p></blockquote>`);
      continue;
    }
    out.push(`<p>${lines.map(inlineMd).join("<br/>")}</p>`);
  }
  return out.join("\n");
}

const ALLOWED_IFRAME_HOSTS = /^https:\/\/(www\.youtube(-nocookie)?\.com|player\.vimeo\.com|docs\.google\.com|drive\.google\.com)\//i;

/** Lọc HTML: bỏ script/style/object, thuộc tính on*, URL javascript:, iframe ngoài whitelist. */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return "";
  let s = String(html);
  s = s.replace(/<\s*(script|style|object|embed|link|meta|base|form|input|button|textarea|select)\b[\s\S]*?(<\s*\/\s*\1\s*>|\/?>)/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/(href|src|xlink:href|action|formaction)\s*=\s*("|')\s*(javascript|vbscript|data):[^"']*\2/gi, '$1="#"');
  s = s.replace(/(href|src)\s*=\s*(javascript|vbscript|data):[^\s>]*/gi, '$1="#"');
  s = s.replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe>/gi, (m, attrs: string) => {
    const src = attrs.match(/src\s*=\s*("|')([^"']+)\1/i)?.[2] || "";
    return ALLOWED_IFRAME_HOSTS.test(src) ? m : "";
  });
  return s;
}

/** Chuẩn hoá khi lưu: văn bản thường -> HTML, rồi lọc. */
export function normalizeContentHtml(input: string | null | undefined): string | null {
  const html = sanitizeHtml(textToHtml(input || ""));
  return html.trim() ? html : null;
}

/** Lấy danh sách <li> dạng text (dùng cho bullet giáo trình offline). */
export function extractListItems(html: string | null | undefined): string[] {
  if (!html) return [];
  const items: string[] = [];
  const re = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = m[1].replace(/<[^>]+>/g, "").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
    if (text) items.push(text);
  }
  return items;
}

/** Text thuần (cho meta description / JSON-LD). */
export function htmlToText(html: string | null | undefined, max = 300): string {
  if (!html) return "";
  const t = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "..." : t;
}
