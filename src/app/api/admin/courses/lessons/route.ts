import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, courseIdOfSection, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";
import { uniqueLessonSlug } from "@/lib/courses/lesson-slug";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Thêm bài học. Body: { section_id, title, type? } */
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();
  const body = await req.json().catch(() => ({}));
  const sectionId = String(body.section_id || "");
  if (!UUID_RE.test(sectionId)) return bad("Chọn chương");
  const title = String(body.title || "").trim();
  if (!title) return bad("Nhập tên bài học");
  const type = ["video", "text", "file"].includes(body.type) ? body.type : "video";
  const courseId = await courseIdOfSection(sectionId);
  if (!courseId) return bad("Không tìm thấy chương", 404);

  const sb = getSupabaseAdmin();
  const slug = await uniqueLessonSlug(courseId, title);
  const { data: last } = await sb.from("lessons").select("sort").eq("section_id", sectionId).order("sort", { ascending: false }).limit(1);
  const { data, error } = await sb
    .from("lessons")
    .insert({ section_id: sectionId, title, type, slug, sort: (Number(last?.[0]?.sort) || 0) + 10 })
    .select("*")
    .single();
  if (error || !data) return bad(error?.message || "Không tạo được bài học", 500);
  await revalidateByCourseId(courseId);
  return NextResponse.json({ lesson: data });
}
