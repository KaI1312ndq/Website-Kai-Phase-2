// Kiểm tra dữ liệu lớp offline (class_runs) từ form admin.

const STATUSES = ["open", "full", "closed", "done"];

function int(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(String(v).replace(/[^\d-]/g, "")));
  return Number.isFinite(n) ? n : null;
}

export function runFields(body: Record<string, unknown>, creating: boolean): { fields: Record<string, unknown> } | { error: string } {
  const f: Record<string, unknown> = {};
  if (creating || "name" in body) {
    const name = String(body.name || "").trim();
    if (!name) return { error: "Nhập tên lớp, ví dụ: Khoá 2" };
    f.name = name;
  }
  if ("start_date" in body) {
    const d = String(body.start_date || "").trim();
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return { error: "Ngày khai giảng dạng YYYY-MM-DD" };
    f.start_date = d || null;
  }
  for (const k of ["schedule_text", "location", "price_note"]) {
    if (k in body) f[k] = String(body[k] ?? "").trim() || null;
  }
  for (const k of ["sessions", "capacity_min", "capacity_max", "sale_price"]) {
    if (k in body) {
      const n = int(body[k]);
      if (n !== null && n < 0) return { error: "Số không hợp lệ" };
      f[k] = n;
    }
  }
  if ("price" in body) {
    const n = int(body.price);
    if (n === null || n < 0) return { error: "Học phí không hợp lệ" };
    f.price = n;
  }
  if ("status" in body) {
    if (!STATUSES.includes(String(body.status))) return { error: "Trạng thái không hợp lệ" };
    f.status = body.status;
  }
  if (typeof f.capacity_min === "number" && typeof f.capacity_max === "number" && f.capacity_min > f.capacity_max) {
    return { error: "Sĩ số tối thiểu lớn hơn tối đa" };
  }
  return { fields: f };
}
