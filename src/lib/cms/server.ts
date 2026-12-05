import "server-only";
import type { Field, ResourceConfig } from "./resources";
import { toSlug } from "./slug";
import { prepareContent, normalizeDashes, type ContentJSON } from "@/lib/content/render";

type Row = Record<string, unknown>;

function str(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

function num(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bool(v: unknown): boolean {
  return v === true || v === "true" || v === 1 || v === "1" || v === "on";
}

function strArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x ?? "").trim()).filter(Boolean);
  if (typeof v === "string") return v.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
  return [];
}

function isoDate(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function safeUrl(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  if (/^(https?:|mailto:|tel:)/i.test(s) || s.startsWith("/")) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return `https://${s}`;
  return null;
}

/** Chuẩn hoá chữ hiển thị: bỏ "—" và "→" */
function clean(s: string | null): string | null {
  return s === null ? null : normalizeDashes(s);
}

function coerce(field: Field, value: unknown): unknown {
  switch (field.type) {
    case "text":
    case "textarea":
    case "select":
      return clean(str(value));
    case "slug":
      return str(value) ? toSlug(String(value)) : null;
    case "number":
      return num(value);
    case "boolean":
      return bool(value);
    case "tags":
      return strArray(value).map((s) => normalizeDashes(s));
    case "images":
      return strArray(value).map((s) => safeUrl(s)).filter(Boolean);
    case "image":
    case "url":
    case "fileUrl":
      return safeUrl(value);
    case "datetime":
      return isoDate(value);
    case "privateFile":
    case "ref":
      return str(value);
    case "richtext":
      return value;
    default:
      return value;
  }
}

/**
 * Biến payload từ form thành dòng DB, chỉ giữ field khai báo trong config.
 * partial = true: chỉ xử lý key có mặt trong payload (PATCH).
 */
export function buildRow(
  cfg: ResourceConfig,
  payload: Row,
  opts: { partial: boolean; existing?: Row | null },
): { row: Row; errors: string[] } {
  const row: Row = {};
  const errors: string[] = [];
  const json: Record<string, Row> = {};

  for (const field of cfg.fields) {
    const present = Object.prototype.hasOwnProperty.call(payload, field.key);
    if (opts.partial && !present) {
      if (field.type === "privateFile" && field.nameKey && Object.prototype.hasOwnProperty.call(payload, field.nameKey)) {
        row[field.nameKey] = str(payload[field.nameKey]);
      }
      continue;
    }
    let value = coerce(field, payload[field.key]);

    if (field.type === "slug" && !value && field.from) {
      const src = payload[field.from] ?? opts.existing?.[field.from];
      value = src ? toSlug(String(src)) : null;
    }
    if (field.type === "number" && typeof value === "number") {
      let n: number = value;
      if (field.min !== undefined && n < field.min) n = field.min;
      if (field.max !== undefined && n > field.max) n = field.max;
      value = n;
    }
    if (typeof value === "string" && field.maxLength && value.length > field.maxLength * 2) {
      value = value.slice(0, field.maxLength * 2);
    }

    const empty = value === null || value === undefined || (Array.isArray(value) && field.required && value.length === 0);
    if (field.required && empty) {
      errors.push(`Thiếu "${field.label}"`);
      continue;
    }

    if (field.type === "richtext" && cfg.richtext) {
      const prepared = prepareContent((value as ContentJSON) || null, { normalize: true });
      row[cfg.richtext.json] = prepared.json;
      row[cfg.richtext.html] = prepared.html;
      if (cfg.richtext.text) row[cfg.richtext.text] = prepared.text;
      if (cfg.richtext.readTime) row[cfg.richtext.readTime] = prepared.readTime;
      continue;
    }

    if (field.key.includes(".")) {
      const [col, sub] = field.key.split(".", 2);
      json[col] = json[col] || {};
      json[col][sub] = value;
      continue;
    }

    // Cột NOT NULL dạng mảng/boolean không nhận null
    if (value === null && (field.type === "tags" || field.type === "images")) value = [];
    row[field.key] = value;

    if (field.type === "privateFile" && field.nameKey) {
      row[field.nameKey] = value ? str(payload[field.nameKey]) : null;
    }
  }

  // Gộp khoá jsonb với giá trị cũ để không mất khoá khác
  for (const [col, patch] of Object.entries(json)) {
    const prev = (opts.existing?.[col] as Row | undefined) || {};
    const merged: Row = { ...prev };
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === "") delete merged[k];
      else merged[k] = v;
    }
    row[col] = merged;
  }

  // Quy tắc riêng
  if (cfg.key === "posts") {
    const status = (row.status ?? opts.existing?.status) as string | undefined;
    if ("status" in row || "published_at" in row) {
      const pub = (row.published_at ?? (opts.partial ? opts.existing?.published_at : null)) as string | null;
      if (status === "published" && !pub) row.published_at = new Date().toISOString();
      if (status === "scheduled") {
        if (!pub) errors.push("Hẹn giờ cần chọn ngày đăng");
        else if (new Date(pub).getTime() <= Date.now()) row.status = "published";
      }
    }
    if (typeof row.seo_title === "string" && row.seo_title.length > 70) row.seo_title = row.seo_title.slice(0, 70);
  }
  if (cfg.key === "vouchers" && typeof row.code === "string") {
    const code = row.code.toUpperCase().replace(/\s+/g, "");
    row.code = code;
    if (!/^[A-Z0-9_-]{2,40}$/.test(code)) errors.push("Mã voucher chỉ gồm chữ, số, - và _ (2-40 ký tự)");
  }
  if (cfg.key === "vouchers" && row.type === "percent" && typeof row.value === "number" && row.value > 100) {
    errors.push("Giảm theo % không được quá 100");
  }

  return { row, errors };
}

/** Thông báo lỗi Postgres dễ hiểu */
export function friendlyDbError(message: string): string {
  if (/duplicate key/i.test(message)) {
    if (/slug/i.test(message)) return "Slug đã tồn tại, hãy đổi slug khác";
    if (/code/i.test(message)) return "Mã đã tồn tại";
    return "Dữ liệu bị trùng với bản ghi khác";
  }
  if (/violates check constraint/i.test(message)) return "Giá trị không hợp lệ";
  if (/violates foreign key/i.test(message)) return "Bản ghi đang được tham chiếu hoặc tham chiếu không tồn tại";
  return message;
}
