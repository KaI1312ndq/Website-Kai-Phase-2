import { NextRequest, NextResponse } from "next/server";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, videoInboxDir } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO_CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_SIZE = 20 * 1024 * 1024 * 1024; // 20GB
const ALLOWED_EXT = [".mp4", ".mov", ".m4v", ".mkv", ".webm"];

/**
 * Bắt đầu upload video bài học. Body: { filename, size }
 * Tạo course_video_assets (status uploading) + thư mục trong KAI_VIDEO_INBOX.
 * Sau đó client PUT từng chunk vào /video/[assetId]/chunk?offset=..., rồi POST /complete.
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();
  const body = await req.json().catch(() => ({}));
  const filename = String(body.filename || "").trim().slice(0, 200);
  const size = Number(body.size);
  const ext = path.extname(filename).toLowerCase();
  if (!filename || !ALLOWED_EXT.includes(ext)) return bad(`Chỉ nhận file video ${ALLOWED_EXT.join(", ")}`);
  if (!Number.isSafeInteger(size) || size <= 0) return bad("Kích thước file không hợp lệ");
  if (size > MAX_SIZE) return bad("File quá lớn (tối đa 20GB)");

  const { data, error } = await getSupabaseAdmin()
    .from("course_video_assets")
    .insert({ status: "uploading", original_filename: filename, size_bytes: size })
    .select("id")
    .single();
  if (error || !data) return bad(error?.message || "Không tạo được video", 500);
  try {
    await mkdir(path.join(videoInboxDir(), String(data.id)), { recursive: true });
  } catch (e) {
    await getSupabaseAdmin().from("course_video_assets").update({ status: "failed", error: "Không tạo được thư mục inbox" }).eq("id", data.id);
    return bad(`Không tạo được thư mục nhận video: ${e instanceof Error ? e.message : e}`, 500);
  }
  return NextResponse.json({ assetId: data.id, chunkSize: VIDEO_CHUNK_SIZE });
}
