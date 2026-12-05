import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Sắp xếp lại chương và bài. Body: { sections: string[], lessons: { [sectionId]: string[] } }
 * Thứ tự trong mảng = thứ tự hiển thị. Bài có thể chuyển chương (cùng khoá).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const sb = getSupabaseAdmin();

  const { data: secs } = await sb.from("course_sections").select("id").eq("course_id", id);
  const owned = new Set((secs || []).map((s) => String(s.id)));
  const sectionOrder: string[] = Array.isArray(body.sections) ? body.sections.map(String) : [];
  if (sectionOrder.some((s) => !owned.has(s))) return bad("Chương không thuộc khoá này");

  const lessonMap = (body.lessons && typeof body.lessons === "object" ? body.lessons : {}) as Record<string, unknown>;
  const allLessonIds = Object.values(lessonMap).flatMap((v) => (Array.isArray(v) ? v.map(String) : []));
  if (Object.keys(lessonMap).some((s) => !owned.has(s))) return bad("Chương không thuộc khoá này");
  if (allLessonIds.length > 0) {
    const { data: ls } = await sb.from("lessons").select("id, section_id").in("id", allLessonIds);
    if ((ls || []).length !== allLessonIds.length || (ls || []).some((l) => !owned.has(String(l.section_id)))) {
      return bad("Bài học không thuộc khoá này");
    }
  }

  for (let i = 0; i < sectionOrder.length; i++) {
    const { error } = await sb.from("course_sections").update({ sort: (i + 1) * 10 }).eq("id", sectionOrder[i]);
    if (error) return bad(error.message, 500);
  }
  for (const [sectionId, ids] of Object.entries(lessonMap)) {
    if (!Array.isArray(ids)) continue;
    for (let i = 0; i < ids.length; i++) {
      const { error } = await sb.from("lessons").update({ sort: (i + 1) * 10, section_id: sectionId }).eq("id", String(ids[i]));
      if (error) return bad(error.message.includes("duplicate") ? "Trùng slug bài trong chương đích, đổi slug rồi thử lại" : error.message, 500);
    }
  }
  await revalidateByCourseId(id);
  return NextResponse.json({ ok: true });
}
