import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, courseIdOfSection, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ sectionId: string }> };

/** Sửa chương. Body: { title?, meta? } */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { sectionId } = await ctx.params;
  if (!UUID_RE.test(sectionId)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const upd: Record<string, unknown> = {};
  if ("title" in body) {
    const t = String(body.title || "").trim();
    if (!t) return bad("Tên chương không được trống");
    upd.title = t;
  }
  if (body.meta && typeof body.meta === "object") upd.meta = body.meta;
  if (Object.keys(upd).length === 0) return bad("Không có gì để cập nhật");
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("course_sections").update(upd).eq("id", sectionId).select("*").single();
  if (error || !data) return bad(error?.message || "Không lưu được", 500);
  await revalidateByCourseId(String(data.course_id));
  return NextResponse.json({ section: data });
}

/** Xoá chương: chỉ khi chương không còn bài. */
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { sectionId } = await ctx.params;
  if (!UUID_RE.test(sectionId)) return bad("id không hợp lệ");
  const sb = getSupabaseAdmin();
  const { count } = await sb.from("lessons").select("id", { count: "exact", head: true }).eq("section_id", sectionId);
  if ((count || 0) > 0) return bad("Chương còn bài học. Xoá hoặc chuyển bài sang chương khác trước.");
  const courseId = await courseIdOfSection(sectionId);
  const { error } = await sb.from("course_sections").delete().eq("id", sectionId);
  if (error) return bad(error.message, 500);
  if (courseId) await revalidateByCourseId(courseId);
  return NextResponse.json({ ok: true });
}
