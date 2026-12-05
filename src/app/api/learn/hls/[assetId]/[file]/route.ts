import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { canPlayAsset } from "@/lib/courses/access";
import { getObjectText, isR2Configured, presignGet, videoPrefix } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_RE = /^[a-z0-9_-]+\.(m3u8|ts|m4s|mp4|key)$/i;
const SEGMENT_TTL = 2 * 3600; // link segment ký hạn 2 giờ

/**
 * Phát HLS có kiểm tra quyền.
 *  - master.m3u8 / <rendition>.m3u8: đọc từ R2, viết lại URL -> variant trỏ về route này, segment -> link R2 ký hạn.
 *  - file khác (.ts lẻ): redirect 302 sang link R2 ký hạn.
 * Cấu trúc trên R2 (worker tạo): videos/<assetId>/master.m3u8, videos/<assetId>/720p.m3u8, videos/<assetId>/720p_00001.ts
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ assetId: string; file: string }> }) {
  const { assetId, file } = await ctx.params;
  if (!UUID_RE.test(assetId) || !FILE_RE.test(file)) {
    return NextResponse.json({ error: "Không hợp lệ" }, { status: 400 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "Chưa cấu hình kho video" }, { status: 503 });
  }

  const { userId } = await auth();
  const allowed = await canPlayAsset(assetId, userId);
  if (!allowed) {
    return NextResponse.json({ error: userId ? "Bạn chưa có quyền xem video này" : "Cần đăng nhập" }, { status: userId ? 403 : 401 });
  }

  const prefix = videoPrefix(assetId);
  const key = prefix + file;

  if (!file.toLowerCase().endsWith(".m3u8")) {
    const url = await presignGet(key, SEGMENT_TTL);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
  }

  const text = await getObjectText(key);
  if (text === null) return NextResponse.json({ error: "Không tìm thấy playlist" }, { status: 404 });

  const base = `/api/learn/hls/${assetId}/`;
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) {
      // URI trong thẻ (vd #EXT-X-KEY:URI="...", #EXT-X-MAP:URI="...") -> ký link luôn
      if (line.startsWith("#") && /URI="([^"]+)"/.test(line)) {
        const m = line.match(/URI="([^"]+)"/);
        const name = m ? m[1].split("/").pop() || "" : "";
        if (name && FILE_RE.test(name) && !/^https?:/i.test(m![1])) {
          const signed = name.endsWith(".m3u8") ? base + name : await presignGet(prefix + name, SEGMENT_TTL);
          out.push(line.replace(/URI="[^"]+"/, `URI="${signed}"`));
          continue;
        }
      }
      out.push(raw);
      continue;
    }
    if (/^https?:\/\//i.test(line)) {
      out.push(line);
      continue;
    }
    const name = line.split("?")[0].split("/").pop() || "";
    if (!FILE_RE.test(name)) {
      out.push(line);
      continue;
    }
    if (name.toLowerCase().endsWith(".m3u8")) out.push(base + name);
    else out.push(await presignGet(prefix + name, SEGMENT_TTL));
  }

  return new NextResponse(out.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.apple.mpegurl",
      "Cache-Control": "private, no-store",
    },
  });
}
