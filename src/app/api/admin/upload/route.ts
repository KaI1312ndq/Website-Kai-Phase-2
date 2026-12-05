import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, jsonError } from "@/lib/cms/guard";
import { uploadMedia, MEDIA_BUCKET, PRIVATE_BUCKET, IMAGE_MIME } from "@/lib/cms/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/admin/upload (multipart)
 *   file: File
 *   bucket?: "media" (mặc định, công khai) | "private-files" (file bán, tải bằng signed URL)
 *   folder?: thư mục con, vd "posts", "products"
 *   kind?: "image" -> chỉ nhận ảnh
 *   alt?: mô tả ảnh
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;

  const form = await req.formData().catch(() => null);
  if (!form) return jsonError("Dữ liệu không hợp lệ");
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Chưa chọn file");

  const bucket = form.get("bucket") === PRIVATE_BUCKET ? PRIVATE_BUCKET : MEDIA_BUCKET;
  const folder = String(form.get("folder") || "uploads");
  const kind = String(form.get("kind") || "");
  const alt = form.get("alt") ? String(form.get("alt")) : null;
  const mime = file.type || "application/octet-stream";
  if (kind === "image" && !IMAGE_MIME.includes(mime)) return jsonError("Chỉ nhận file ảnh (png, jpg, webp, gif, avif, svg)");

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const media = await uploadMedia({ buffer, filename: file.name || "file", mime, bucket, folder, createdBy: guard.userId, alt });
    return NextResponse.json({ ok: true, ...media });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Upload lỗi", 500);
  }
}
