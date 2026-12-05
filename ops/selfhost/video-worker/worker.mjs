#!/usr/bin/env node
// Video worker: chuyển video bài học (course_video_assets.status = 'processing') sang HLS và đẩy lên R2.
//
// Luồng: admin upload -> file nằm ở KAI_VIDEO_INBOX/<assetId>/source.<ext>, status 'processing'
//   -> worker nhận việc (đặt processing_started_at), ffprobe, ffmpeg ra 1080p/720p/480p (bỏ mức cao hơn nguồn),
//      segment 6s, master.m3u8 -> upload R2 prefix videos/<assetId>/ -> status 'ready' + duration + renditions
//   -> xoá file tạm và file nguồn. Lỗi -> status 'failed' + error, giữ file nguồn để admin bấm "Xử lý lại".
//
// Env (nạp qua ops/selfhost/run-with-env.sh):
//   SUPABASE_INTERNAL_URL | NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_VIDEO (mặc định kai-course-video)
//   KAI_VIDEO_INBOX (mặc định ~/kai-web/video-inbox)
//   KAI_VIDEO_ENCODER: libx264 (mặc định, chất lượng ổn định) | h264_videotoolbox (nhanh hơn trên Apple Silicon)
//   FFMPEG_BIN / FFPROBE_BIN (mặc định /opt/homebrew/bin/ffmpeg, ffprobe)
//   VIDEO_WORKER_POLL_SEC (mặc định 15)
// Chạy 1 lần rồi thoát: node worker.mjs --once

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const ONCE = process.argv.includes("--once");
const POLL_MS = Math.max(5, Number(process.env.VIDEO_WORKER_POLL_SEC) || 15) * 1000;
const STALE_CLAIM_MS = 6 * 3600 * 1000; // việc bị kẹt quá 6 giờ (worker chết giữa chừng) -> nhận lại
const SEGMENT_SEC = 6;
const ENCODER = process.env.KAI_VIDEO_ENCODER || "libx264";
const FFMPEG = process.env.FFMPEG_BIN || (existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg");
const FFPROBE = process.env.FFPROBE_BIN || (existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe");

// Bậc chất lượng (theo cạnh ngắn của khung hình). Bitrate tính bằng kbps.
const LADDER = [
  { name: "1080p", short: 1080, vMax: 5000, aBit: 128 },
  { name: "720p", short: 720, vMax: 2800, aBit: 128 },
  { name: "480p", short: 480, vMax: 1200, aBit: 96 },
];

function log(...a) {
  console.log(new Date().toISOString(), "[video-worker]", ...a);
}

function inboxDir() {
  const raw = process.env.KAI_VIDEO_INBOX || "~/kai-web/video-inbox";
  return path.resolve(raw.startsWith("~") ? path.join(os.homedir(), raw.slice(1)) : raw);
}

function supabase() {
  const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Thiếu SUPABASE_INTERNAL_URL/NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null;
  return new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
}
const BUCKET = process.env.R2_BUCKET_VIDEO || "kai-course-video";

function run(bin, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; if (err.length > 200_000) err = err.slice(-100_000); });
    p.on("error", reject);
    p.on("close", (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`${path.basename(bin)} thoát mã ${code}: ${err.trim().split("\n").slice(-6).join(" | ")}`));
    });
  });
}

async function probe(file) {
  const json = JSON.parse(await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file]));
  const v = (json.streams || []).find((s) => s.codec_type === "video");
  if (!v) throw new Error("File không có luồng video");
  const hasAudio = (json.streams || []).some((s) => s.codec_type === "audio");
  let w = Number(v.width) || 0;
  let h = Number(v.height) || 0;
  const rot = Math.abs(Number(v.tags?.rotate) || Number((v.side_data_list || []).find((x) => x.rotation !== undefined)?.rotation) || 0);
  if (rot === 90 || rot === 270) [w, h] = [h, w];
  const duration = Number(json.format?.duration) || Number(v.duration) || 0;
  if (!w || !h) throw new Error("Không đọc được kích thước video");
  return { w, h, duration, hasAudio };
}

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

function planRenditions(src) {
  const short = Math.min(src.w, src.h);
  const landscape = src.w >= src.h;
  let rungs = LADDER.filter((r) => r.short <= short);
  if (rungs.length === 0) rungs = [{ ...LADDER[LADDER.length - 1], short: even(short), name: `${even(short)}p` }];
  return rungs.map((r) => {
    const scale = r.short / short;
    const w = landscape ? even(src.w * scale) : even(r.short);
    const h = landscape ? even(r.short) : even(src.h * scale);
    return { ...r, w, h };
  });
}

async function encode(src, info, r, outDir) {
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", src, "-map", "0:v:0"];
  if (info.hasAudio) args.push("-map", "0:a:0");
  args.push("-vf", `scale=${r.w}:${r.h}:flags=lanczos,format=yuv420p`);
  if (ENCODER === "h264_videotoolbox") {
    args.push("-c:v", "h264_videotoolbox", "-b:v", `${Math.round(r.vMax * 0.85)}k`, "-maxrate", `${r.vMax}k`, "-bufsize", `${r.vMax * 2}k`, "-profile:v", "high");
  } else {
    args.push("-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-crf", "21", "-maxrate", `${r.vMax}k`, "-bufsize", `${r.vMax * 2}k`);
  }
  args.push("-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SEC})`, "-sc_threshold", "0");
  if (info.hasAudio) args.push("-c:a", "aac", "-b:a", `${r.aBit}k`, "-ac", "2", "-ar", "48000");
  args.push(
    "-f", "hls",
    "-hls_time", String(SEGMENT_SEC),
    "-hls_playlist_type", "vod",
    "-hls_flags", "independent_segments",
    "-hls_segment_filename", path.join(outDir, `${r.name}_%05d.ts`),
    path.join(outDir, `${r.name}.m3u8`),
  );
  await run(FFMPEG, args);
}

async function measureBandwidth(outDir, name, duration) {
  const files = (await readdir(outDir)).filter((f) => f.startsWith(`${name}_`) && f.endsWith(".ts"));
  let total = 0;
  let peak = 0;
  for (const f of files) {
    const s = (await stat(path.join(outDir, f))).size;
    total += s;
    peak = Math.max(peak, s);
  }
  const avg = duration > 0 ? Math.round((total * 8) / duration) : 0;
  const peakBps = Math.round((peak * 8) / SEGMENT_SEC);
  return { avg, peak: Math.max(avg, peakBps) };
}

function masterPlaylist(rungs) {
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", "#EXT-X-INDEPENDENT-SEGMENTS"];
  for (const r of rungs) {
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},AVERAGE-BANDWIDTH=${r.avgBandwidth},RESOLUTION=${r.w}x${r.h},CODECS="avc1.640028${r.hasAudio ? ",mp4a.40.2" : ""}"`);
    lines.push(`${r.name}.m3u8`);
  }
  return lines.join("\n") + "\n";
}

async function uploadDir(s3, dir, prefix) {
  const files = await readdir(dir);
  let i = 0;
  const worker = async () => {
    while (i < files.length) {
      const f = files[i++];
      const isPlaylist = f.endsWith(".m3u8");
      const body = await readFile(path.join(dir, f));
      await s3.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: `${prefix}${f}`,
        Body: body,
        ContentType: isPlaylist ? "application/vnd.apple.mpegurl" : "video/mp2t",
        CacheControl: isPlaylist ? "private, max-age=60" : "private, max-age=31536000, immutable",
      }));
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return files.length;
}

async function claimNext(sb) {
  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS).toISOString();
  const { data: candidates, error } = await sb
    .from("course_video_assets")
    .select("id, source_path, processing_started_at")
    .eq("status", "processing")
    .or(`processing_started_at.is.null,processing_started_at.lt.${staleBefore}`)
    .order("created_at", { ascending: true })
    .limit(5);
  if (error) throw new Error(error.message);
  for (const c of candidates || []) {
    let q = sb.from("course_video_assets").update({ processing_started_at: new Date().toISOString() }).eq("id", c.id).eq("status", "processing");
    q = c.processing_started_at ? q.eq("processing_started_at", c.processing_started_at) : q.is("processing_started_at", null);
    const { data: got } = await q.select("id, source_path, original_filename");
    if (got && got.length > 0) return got[0];
  }
  return null;
}

async function processAsset(sb, s3, asset) {
  const id = asset.id;
  const src = asset.source_path;
  const outDir = path.join(inboxDir(), id, "hls");
  log(`Bắt đầu ${id} (${asset.original_filename || "video"})`);
  try {
    if (!src || !existsSync(src)) throw new Error("Không tìm thấy file nguồn trong inbox. Hãy tải video lên lại.");
    await rm(outDir, { recursive: true, force: true });
    await mkdir(outDir, { recursive: true });

    const info = await probe(src);
    const rungs = planRenditions(info);
    log(`${id}: nguồn ${info.w}x${info.h}, ${Math.round(info.duration)}s -> ${rungs.map((r) => r.name).join(", ")}`);

    const done = [];
    for (const r of rungs) {
      const t0 = Date.now();
      await encode(src, info, r, outDir);
      const bw = await measureBandwidth(outDir, r.name, info.duration);
      done.push({ ...r, hasAudio: info.hasAudio, bandwidth: bw.peak || (r.vMax + r.aBit) * 1000, avgBandwidth: bw.avg || r.vMax * 1000 });
      log(`${id}: xong ${r.name} trong ${Math.round((Date.now() - t0) / 1000)}s`);
    }
    // Mức cao nhất đứng đầu master: player tự chọn theo băng thông.
    await writeFile(path.join(outDir, "master.m3u8"), masterPlaylist(done));

    const prefix = `videos/${id}/`;
    const n = await uploadDir(s3, outDir, prefix);
    log(`${id}: đã upload ${n} file lên R2 ${BUCKET}/${prefix}`);

    const duration = Math.round(info.duration);
    const { error } = await sb
      .from("course_video_assets")
      .update({
        status: "ready",
        r2_prefix: prefix,
        duration_sec: duration,
        renditions: done.map((r) => ({ name: r.name, height: r.h, width: r.w, bandwidth: r.bandwidth })),
        error: null,
        source_path: null,
      })
      .eq("id", id);
    if (error) throw new Error(`Cập nhật DB lỗi: ${error.message}`);
    await sb.from("lessons").update({ duration_sec: duration }).eq("video_asset_id", id);

    await rm(path.join(inboxDir(), id), { recursive: true, force: true });
    log(`${id}: sẵn sàng`);
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 900);
    log(`${id}: LỖI ${msg}`);
    await sb.from("course_video_assets").update({ status: "failed", error: msg }).eq("id", id);
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
  }
}

let stopping = false;
process.on("SIGTERM", () => { stopping = true; log("Nhận SIGTERM, dừng sau việc hiện tại"); });
process.on("SIGINT", () => { stopping = true; });

async function main() {
  const sb = supabase();
  log(`Khởi động. inbox=${inboxDir()} encoder=${ENCODER} bucket=${BUCKET}`);
  let warnedR2 = false;
  while (!stopping) {
    try {
      const s3 = r2();
      if (!s3) {
        if (!warnedR2) log("Chưa cấu hình R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY). Video sẽ chờ ở trạng thái processing.");
        warnedR2 = true;
      } else {
        const asset = await claimNext(sb);
        if (asset) {
          await processAsset(sb, s3, asset);
          continue; // có thể còn việc, xử lý tiếp ngay
        }
      }
    } catch (e) {
      log("Lỗi vòng lặp:", e instanceof Error ? e.message : e);
    }
    if (ONCE) break;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  log("Thoát");
}

export { probe, planRenditions, encode, measureBandwidth, masterPlaylist };

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
