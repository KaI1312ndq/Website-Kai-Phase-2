import { NextRequest, NextResponse } from "next/server";
import { rename, stat } from "node:fs/promises";
import path from "node:path";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, courseIdOfLesson, forbidden, requireAdmin, revalidateByCourseId, UUID_RE, videoInboxDir } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Kết thúc upload: kiểm tra đủ byte, đổi tên thành file nguồn, chuyển status -> processing
 * (worker video-worker sẽ nhận và chuyển HLS). Body: { lessonId? } gắn video vào bài học.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ assetId: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { assetId } = await ctx.params;
  if (!UUID_RE.test(assetId)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const sb = getSupabaseAdmin();
  const { data: asset } = await sb.from("course_video_assets").select("status, size_bytes, original_filename").eq("id", assetId).maybeSingle();
  if (!asset) return bad("Không tìm thấy video", 404);
  if (asset.status !== "uploading") return bad("Video đã được xử lý hoặc đang xử lý", 409);

  const dir = path.join(videoInboxDir(), assetId);
  const part = path.join(dir, "upload.part");
  let size = 0;
  try { size = (await stat(part)).size; } catch { /* chưa có file */ }
  if (size !== Number(asset.size_bytes)) return bad(`File chưa tải lên đủ (${size}/${asset.size_bytes} byte)`, 409);

  const ext = (path.extname(String(asset.original_filename || "")).toLowerCase() || ".mp4").replace(/[^.a-z0-9]/g, "");
  const source = path.join(dir, `source${ext}`);
  await rename(part, source);

  const { error } = await sb
    .from("course_video_assets")
    .update({ status: "processing", source_path: source, error: null, processing_started_at: null })
    .eq("id", assetId);
  if (error) return bad(error.message, 500);

  const lessonId = String(body.lessonId || "");
  if (UUID_RE.test(lessonId)) {
    await sb.from("lessons").update({ video_asset_id: assetId, type: "video" }).eq("id", lessonId);
    const courseId = await courseIdOfLesson(lessonId);
    if (courseId) await revalidateByCourseId(courseId);
  }
  return NextResponse.json({ ok: true, status: "processing" });
}
