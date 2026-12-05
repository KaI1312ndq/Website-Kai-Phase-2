import "server-only";
import { createHash, randomUUID } from "crypto";
import { getSupabaseAdmin, toPublicSupabaseUrl } from "@/lib/supabase/admin";

export const MEDIA_BUCKET = "media";
export const PRIVATE_BUCKET = "private-files";
export type MediaBucket = typeof MEDIA_BUCKET | typeof PRIVATE_BUCKET;

export const IMAGE_MIME = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/svg+xml"];
const MAX_PUBLIC_BYTES = 50 * 1024 * 1024;
const MAX_PRIVATE_BYTES = 100 * 1024 * 1024; // giới hạn bởi middleware body size + Cloudflare tunnel (100MB)

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

function safeName(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return base.slice(-80) || "file";
}

function extOf(filename: string, mime: string): string {
  const m = filename.match(/\.([a-zA-Z0-9]{1,8})$/);
  return (m?.[1] || EXT_BY_MIME[mime] || "bin").toLowerCase();
}

export type UploadedMedia = {
  id: string | null;
  bucket: MediaBucket;
  path: string;
  url: string | null;
  mime: string;
  size: number;
  name: string;
};

/**
 * Tải file lên storage. Bucket `media` công khai (trả URL), `private-files` riêng tư
 * (chỉ trả path, tải về bằng signed URL). Ghi 1 dòng vào bảng media.
 */
export async function uploadMedia(opts: {
  buffer: Buffer;
  filename: string;
  mime: string;
  bucket?: MediaBucket;
  folder?: string;
  createdBy?: string | null;
  alt?: string | null;
}): Promise<UploadedMedia> {
  const bucket = opts.bucket || MEDIA_BUCKET;
  const max = bucket === PRIVATE_BUCKET ? MAX_PRIVATE_BYTES : MAX_PUBLIC_BYTES;
  if (opts.buffer.length > max) throw new Error(`File quá lớn (tối đa ${Math.round(max / 1024 / 1024)}MB)`);
  if (bucket === MEDIA_BUCKET && opts.mime === "image/svg+xml") {
    // SVG có thể chứa script -> chỉ cho phép khi không có thẻ script / on*= handler
    const text = opts.buffer.toString("utf8");
    if (/<script|on[a-z]+\s*=|javascript:/i.test(text)) throw new Error("SVG chứa mã script, không cho phép");
  }

  const folder = (opts.folder || "uploads").replace(/[^a-z0-9/_-]/gi, "").replace(/^\/+|\/+$/g, "") || "uploads";
  const ym = new Date().toISOString().slice(0, 7);
  const hash = createHash("sha1").update(opts.buffer).digest("hex").slice(0, 10);
  const ext = extOf(opts.filename, opts.mime);
  const stem = safeName(opts.filename.replace(/\.[^.]+$/, ""));
  const path =
    bucket === PRIVATE_BUCKET
      ? `${folder}/${randomUUID()}/${stem}.${ext}`
      : `${folder}/${ym}/${stem}-${hash}.${ext}`;

  const sb = getSupabaseAdmin();
  const { error } = await sb.storage.from(bucket).upload(path, opts.buffer, {
    contentType: opts.mime || "application/octet-stream",
    upsert: true,
    cacheControl: bucket === MEDIA_BUCKET ? "31536000" : "3600",
  });
  if (error) throw new Error(`Upload lỗi: ${error.message}`);

  const url = bucket === MEDIA_BUCKET ? toPublicSupabaseUrl(sb.storage.from(bucket).getPublicUrl(path).data.publicUrl) : null;

  const { data: row } = await sb
    .from("media")
    .upsert(
      {
        bucket,
        path,
        url,
        mime: opts.mime,
        size: opts.buffer.length,
        alt: opts.alt || null,
        created_by: opts.createdBy || null,
      },
      { onConflict: "bucket,path" },
    )
    .select("id")
    .maybeSingle();

  return { id: row?.id || null, bucket, path, url, mime: opts.mime, size: opts.buffer.length, name: `${stem}.${ext}` };
}

/** Xoá file khỏi storage + bảng media. */
export async function deleteMedia(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { data: row, error } = await sb.from("media").select("id, bucket, path").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return;
  const { error: rmErr } = await sb.storage.from(row.bucket).remove([row.path]);
  if (rmErr) throw new Error(`Không xoá được file: ${rmErr.message}`);
  await sb.from("media").delete().eq("id", id);
}
