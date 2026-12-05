// Helper hiển thị dùng được cả client lẫn server (không import server-only).

import type { ClassRun, ClassRunStatus, Course } from "./types";

export function formatVnd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "-";
  return `${Number(n).toLocaleString("vi-VN")}đ`;
}

/** Giá phải trả thực tế (ưu tiên giá giảm nếu nhỏ hơn giá gốc). */
export function effectivePrice(p: { price: number; sale_price: number | null }): number {
  if (p.sale_price !== null && p.sale_price !== undefined && p.sale_price >= 0 && p.sale_price < p.price) return p.sale_price;
  return p.price;
}

export function hasDiscount(p: { price: number; sale_price: number | null }): boolean {
  return p.sale_price !== null && p.sale_price !== undefined && p.sale_price < p.price;
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatTotalDuration(sec: number): string {
  if (!sec || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
  return `${m} phút`;
}

export function formatDateVi(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d.length === 10 ? `${d}T00:00:00+07:00` : d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
}

export const CLASS_RUN_STATUS: Record<ClassRunStatus, { label: string; color: string; short: string }> = {
  open: { label: "Đang nhận đăng ký", short: "Đang mở", color: "#5fffaa" },
  full: { label: "Đã đủ học viên - nhận danh sách chờ", short: "Đã đủ chỗ", color: "#ffd479" },
  closed: { label: "Đã đóng đăng ký", short: "Đã đóng", color: "#ff8a9b" },
  done: { label: "Đã kết thúc", short: "Đã kết thúc", color: "#7da9ff" },
};

/** Khai giảng: chỉ hiện ngày nếu còn ở tương lai, tránh ghi ngày đã qua. */
export function classRunStartText(run: Pick<ClassRun, "start_date" | "capacity_min">): string {
  if (run.start_date) {
    const d = new Date(`${run.start_date}T00:00:00+07:00`);
    if (!Number.isNaN(d.getTime()) && d.getTime() >= Date.now() - 24 * 3600 * 1000) return formatDateVi(run.start_date);
  }
  return run.capacity_min ? `Khai giảng khi đủ ${run.capacity_min} học viên` : "Đang chốt lịch khai giảng";
}

export function classRunCapacityText(run: Pick<ClassRun, "capacity_min" | "capacity_max">): string {
  if (run.capacity_min && run.capacity_max) return `Lớp nhỏ ${run.capacity_min}-${run.capacity_max} người`;
  if (run.capacity_max) return `Tối đa ${run.capacity_max} người`;
  return "";
}

/** Đường dẫn landing của khoá. Khoá có landing riêng (meta.landing_path) thì ưu tiên. */
export function courseHref(c: Pick<Course, "slug" | "meta">): string {
  const lp = c.meta?.landing_path;
  if (typeof lp === "string" && lp.startsWith("/")) return lp;
  return `/courses/${c.slug}`;
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
