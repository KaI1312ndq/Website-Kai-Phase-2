import { NextRequest, NextResponse } from "next/server";
import { appendFile, stat } from "node:fs/promises";
import path from "node:path";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, UUID_RE, videoInboxDir } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CHUNK = 16 * 1024 * 1024;

async function sizeOf(file: string): Promise<number> {
  try {
    return (await stat(file)).size;
  } catch {
    return 0;
  }
}

/**
 * Nhận 1 chunk (body nhị phân). Query offset = vị trí byte bắt đầu.
 * Lệch offset -> 409 kèm offset server đang có, client tiếp tục từ đó (upload tiếp được khi rớt mạng).
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ assetId: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { assetId } = await ctx.params;
  if (!UUID_RE.test(assetId)) return bad("id không hợp lệ");
  const offset = Number(req.nextUrl.searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) return bad("offset không hợp lệ");

  const { data: asset } = await getSupabaseAdmin().from("course_video_assets").select("status, size_bytes").eq("id", assetId).maybeSingle();
  if (!asset) return bad("Không tìm thấy video", 404);
  if (asset.status !== "uploading") return bad("Video không ở trạng thái đang tải lên", 409);

  const file = path.join(videoInboxDir(), assetId, "upload.part");
  const current = await sizeOf(file);
  if (current !== offset) return NextResponse.json({ error: "Lệch vị trí", offset: current }, { status: 409 });

  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) return bad("Chunk rỗng");
  if (buf.length > MAX_CHUNK) return bad("Chunk quá lớn", 413);
  if (offset + buf.length > Number(asset.size_bytes)) return bad("Vượt quá kích thước file đã khai báo");
  await appendFile(file, buf);
  return NextResponse.json({ offset: offset + buf.length });
}

/** Hỏi số byte server đã nhận (để upload tiếp). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ assetId: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { assetId } = await ctx.params;
  if (!UUID_RE.test(assetId)) return bad("id không hợp lệ");
  return NextResponse.json({ offset: await sizeOf(path.join(videoInboxDir(), assetId, "upload.part")) });
}
