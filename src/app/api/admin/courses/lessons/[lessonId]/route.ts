import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, courseIdOfLesson, courseIdOfSection, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";
import { uniqueLessonSlug } from "@/lib/courses/lesson-slug";
import { normalizeContentHtml } from "@/lib/courses/html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ lessonId: string }> };

/**
 * Sửa bài học. Body (tuỳ chọn): title, slug, type, section_id, content_html, content_json,
 * file_url, duration_sec, is_preview, video_asset_id (null để gỡ video), meta.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { lessonId } = await ctx.params;
  if (!UUID_RE.test(lessonId)) return bad("id không hợp lệ");
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const courseId = await courseIdOfLesson(lessonId);
  if (!courseId) return bad("Không tìm thấy bài học", 404);

  const upd: Record<string, unknown> = {};
  if ("title" in body) {
    const t = String(body.title || "").trim();
    if (!t) return bad("Tên bài không được trống");
    upd.title = t;
  }
  if ("slug" in body) upd.slug = await uniqueLessonSlug(courseId, String(body.slug || body.title || ""), lessonId);
  if ("type" in body) {
    if (!["video", "text", "file"].includes(String(body.type))) return bad("Loại bài không hợp lệ");
    upd.type = body.type;
  }
  if ("section_id" in body) {
    const sid = String(body.section_id || "");
    if (!UUID_RE.test(sid) || (await courseIdOfSection(sid)) !== courseId) return bad("Chương không thuộc khoá này");
    upd.section_id = sid;
  }
  if ("content_html" in body) upd.content_html = normalizeContentHtml(String(body.content_html ?? ""));
  if ("content_json" in body) upd.content_json = body.content_json ?? null;
  if ("file_url" in body) {
    const u = String(body.file_url || "").trim();
    if (u && !/^https?:\/\//i.test(u) && !u.startsWith("/")) return bad("Link tài liệu phải bắt đầu bằng https://");
    upd.file_url = u || null;
  }
  if ("duration_sec" in body) {
    const d = body.duration_sec === null || body.duration_sec === "" ? null : Math.max(0, Math.round(Number(body.duration_sec)));
    upd.duration_sec = d === null || Number.isFinite(d) ? d : null;
  }
  if ("is_preview" in body) upd.is_preview = Boolean(body.is_preview);
  if ("video_asset_id" in body) {
    const v = body.video_asset_id ? String(body.video_asset_id) : null;
    if (v && !UUID_RE.test(v)) return bad("video không hợp lệ");
    upd.video_asset_id = v;
  }
  if (body.meta && typeof body.meta === "object") upd.meta = body.meta;
  if (Object.keys(upd).length === 0) return bad("Không có gì để cập nhật");

  const { data, error } = await getSupabaseAdmin().from("lessons").update(upd).eq("id", lessonId).select("*").single();
  if (error || !data) return bad(error?.message || "Không lưu được", 500);
  await revalidateByCourseId(courseId);
  return NextResponse.json({ lesson: data });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { lessonId } = await ctx.params;
  if (!UUID_RE.test(lessonId)) return bad("id không hợp lệ");
  const courseId = await courseIdOfLesson(lessonId);
  const { error } = await getSupabaseAdmin().from("lessons").delete().eq("id", lessonId);
  if (error) return bad(error.message, 500);
  if (courseId) await revalidateByCourseId(courseId);
  return NextResponse.json({ ok: true });
}
