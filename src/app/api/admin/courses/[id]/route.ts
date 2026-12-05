import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateCoursePages, UUID_RE } from "@/lib/courses/admin";
import { slugify } from "@/lib/courses/format";
import { normalizeContentHtml } from "@/lib/courses/html";
import type { Course, FaqItem } from "@/lib/courses/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Chi tiết khoá cho trang sửa: thông tin, chương + bài (đủ nội dung), video asset, lớp offline. */
export async function GET(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const sb = getSupabaseAdmin();
  const { data: course, error } = await sb.from("courses").select("*").eq("id", id).maybeSingle();
  if (error) return bad(error.message, 500);
  if (!course) return bad("Không tìm thấy khoá", 404);

  const { data: sections } = await sb.from("course_sections").select("*").eq("course_id", id).order("sort").order("created_at");
  const sectionIds = (sections || []).map((s) => String(s.id));
  const { data: lessons } = sectionIds.length
    ? await sb.from("lessons").select("*").in("section_id", sectionIds).order("sort").order("created_at")
    : { data: [] as Record<string, unknown>[] };
  const assetIds = Array.from(new Set((lessons || []).map((l) => l.video_asset_id).filter(Boolean) as string[]));
  const { data: assets } = assetIds.length
    ? await sb.from("course_video_assets").select("id, status, duration_sec, renditions, original_filename, size_bytes, error, updated_at").in("id", assetIds)
    : { data: [] as Record<string, unknown>[] };
  const { data: runs } = await sb.from("class_runs").select("*").eq("course_id", id).order("sort").order("created_at");

  return NextResponse.json({
    course,
    sections: (sections || []).map((s) => ({ ...s, lessons: (lessons || []).filter((l) => String(l.section_id) === String(s.id)) })),
    assets: assets || [],
    runs: runs || [],
  });
}

function toStringList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string") return v.split("\n").map((x) => x.trim()).filter(Boolean);
  return [];
}

function toFaq(v: unknown): FaqItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => ({ q: String((x as FaqItem)?.q || "").trim(), a: String((x as FaqItem)?.a || "").trim() }))
    .filter((f) => f.q && f.a);
}

function toInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(String(v).replace(/[^\d-]/g, "")));
  return Number.isFinite(n) ? n : null;
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const sb = getSupabaseAdmin();
  const { data: cur } = await sb.from("courses").select("id, slug, meta").eq("id", id).maybeSingle();
  if (!cur) return bad("Không tìm thấy khoá", 404);

  const upd: Record<string, unknown> = {};
  if ("title" in body) {
    const t = String(body.title || "").trim();
    if (t.length < 3) return bad("Tên khoá cần ít nhất 3 ký tự");
    upd.title = t;
  }
  if ("slug" in body) {
    const s = slugify(String(body.slug || ""));
    if (!s) return bad("Slug không hợp lệ");
    if (s !== cur.slug) {
      const { data: dup } = await sb.from("courses").select("id").eq("slug", s).maybeSingle();
      if (dup) return bad(`Slug "${s}" đã tồn tại`, 409);
    }
    upd.slug = s;
  }
  if ("kind" in body) upd.kind = body.kind === "offline" ? "offline" : "online";
  if ("status" in body) upd.status = body.status === "published" ? "published" : "draft";
  for (const k of ["subtitle", "cover_url", "seo_title", "seo_description"] as const) {
    if (k in body) upd[k] = String(body[k] ?? "").trim() || null;
  }
  if ("description_html" in body) upd.description_html = normalizeContentHtml(String(body.description_html ?? ""));
  if ("description_json" in body) upd.description_json = body.description_json ?? null;
  if ("highlights" in body) upd.highlights = toStringList(body.highlights);
  if ("faq" in body) upd.faq = toFaq(body.faq);
  if ("price" in body) {
    const p = toInt(body.price);
    if (p === null || p < 0) return bad("Giá không hợp lệ");
    upd.price = p;
  }
  if ("sale_price" in body) {
    const sp = toInt(body.sale_price);
    if (sp !== null && sp < 0) return bad("Giá giảm không hợp lệ");
    upd.sale_price = sp;
  }
  if ("sort" in body) upd.sort = toInt(body.sort) ?? 0;
  if ("meta" in body && body.meta && typeof body.meta === "object") {
    const merged: Record<string, unknown> = { ...((cur.meta as Record<string, unknown>) || {}) };
    for (const [k, v] of Object.entries(body.meta as Record<string, unknown>)) {
      if (v === null || v === "") delete merged[k];
      else merged[k] = typeof v === "string" ? v.trim() : v;
    }
    upd.meta = merged;
  }
  if (Object.keys(upd).length === 0) return bad("Không có gì để cập nhật");

  const { data, error } = await sb.from("courses").update(upd).eq("id", id).select("*").single();
  if (error || !data) return bad(error?.message || "Không lưu được", 500);
  revalidateCoursePages({ slug: String(cur.slug), meta: (cur.meta || {}) as Course["meta"] });
  revalidateCoursePages({ slug: String(data.slug), meta: (data.meta || {}) as Course["meta"] });
  return NextResponse.json({ course: data });
}

/** Xoá khoá: chỉ cho khoá nháp chưa có học viên / thanh toán. */
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const sb = getSupabaseAdmin();
  const { data: cur } = await sb.from("courses").select("id, slug, status, meta").eq("id", id).maybeSingle();
  if (!cur) return bad("Không tìm thấy khoá", 404);
  if (cur.status !== "draft") return bad("Chuyển khoá về Nháp trước khi xoá");
  const { count: enrCount } = await sb.from("enrollments").select("id", { count: "exact", head: true }).eq("course_id", id);
  const { count: payCount } = await sb.from("payments").select("id", { count: "exact", head: true }).eq("kind", "course").eq("ref_id", id);
  if ((enrCount || 0) > 0 || (payCount || 0) > 0) return bad("Khoá đã có học viên hoặc thanh toán, không xoá được. Hãy để ở trạng thái Nháp.");
  const { error } = await sb.from("courses").delete().eq("id", id);
  if (error) return bad(error.message, 500);
  revalidateCoursePages({ slug: String(cur.slug), meta: (cur.meta || {}) as Course["meta"] });
  return NextResponse.json({ ok: true });
}
