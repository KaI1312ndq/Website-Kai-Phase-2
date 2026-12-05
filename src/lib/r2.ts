// Cloudflare R2 (S3-compatible) cho video khoá học. Bucket riêng tư, phát qua link ký hạn.
// Env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_VIDEO (mặc định kai-course-video).
import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | null = null;

export function r2Bucket(): string {
  return process.env.R2_BUCKET_VIDEO || "kai-course-video";
}

export function isR2Configured(): boolean {
  return Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
}

export function getR2(): S3Client {
  if (client) return client;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 env missing: R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY");
  }
  client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

/** Prefix chuẩn cho 1 video asset: videos/<assetId>/ */
export function videoPrefix(assetId: string): string {
  return `videos/${assetId}/`;
}

export async function getObjectText(key: string): Promise<string | null> {
  try {
    const res = await getR2().send(new GetObjectCommand({ Bucket: r2Bucket(), Key: key }));
    if (!res.Body) return null;
    return await res.Body.transformToString("utf-8");
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === "NoSuchKey" || name === "NotFound") return null;
    throw e;
  }
}

export async function putObject(key: string, body: Uint8Array | string, contentType: string, cacheControl?: string): Promise<void> {
  await getR2().send(new PutObjectCommand({ Bucket: r2Bucket(), Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
}

/** Link GET ký hạn (mặc định 2 giờ). */
export async function presignGet(key: string, expiresInSec = 2 * 3600): Promise<string> {
  return getSignedUrl(getR2(), new GetObjectCommand({ Bucket: r2Bucket(), Key: key }), { expiresIn: expiresInSec });
}
