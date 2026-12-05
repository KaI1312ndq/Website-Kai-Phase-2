/**
 * Chuyển toàn bộ nội dung từ Sanity (dataset công khai) sang Postgres + storage của site.
 *
 * Chạy:
 *   npx tsx scripts/migrate-from-sanity.ts --dry-run          # chỉ đọc Sanity, ghi tmp/migrate-preview/*, in báo cáo đối soát
 *   npx tsx scripts/migrate-from-sanity.ts                    # chạy thật (cần env DB, xem dưới)
 *   npx tsx scripts/migrate-from-sanity.ts --only=posts,settings
 *   npx tsx scripts/migrate-from-sanity.ts --skip-images      # không tải ảnh, giữ URL cdn.sanity.io (không khuyến nghị)
 *   npx tsx scripts/migrate-from-sanity.ts --no-relink        # không đổi comments/order_items sang uuid mới
 *
 * Env chạy thật (đọc từ process.env; có thể dùng `node --env-file=... --import tsx` hoặc export trước):
 *   NEXT_PUBLIC_SUPABASE_URL   URL công khai (vd https://sb.nguyenducquang.website) - dùng dựng URL ảnh
 *   SUPABASE_INTERNAL_URL      (tuỳ chọn) URL nội bộ, vd http://127.0.0.1:8200
 *   SUPABASE_SERVICE_ROLE_KEY  service role key
 *   SANITY_PROJECT_ID / SANITY_DATASET (mặc định b6a2ycgs / production)
 *
 * Idempotent: upsert theo sanity_id; ảnh upsert theo path cố định media/sanity/<hash>.<ext>
 * và bảng media theo source_url. Chạy lại không tạo trùng, không reset view/like đã tăng trên site.
 */
import fs from "node:fs";
import path from "node:path";
import type { JSONContent } from "@tiptap/core";
import {
  prepareContent,
  normalizeDashes,
  contentToText,
  extractHeadings,
} from "../src/lib/content/render";

// ── CLI ──
const argv = process.argv.slice(2);
const DRY = argv.includes("--dry-run");
const SKIP_IMAGES = argv.includes("--skip-images");
const NO_RELINK = argv.includes("--no-relink");
const ONLY = (argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const want = (k: string) => ONLY.length === 0 || ONLY.includes(k);

const PROJECT = process.env.SANITY_PROJECT_ID || process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "b6a2ycgs";
const DATASET = process.env.SANITY_DATASET || process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
const PREVIEW_DIR = path.join(process.cwd(), "tmp", "migrate-preview");
const MEDIA_BUCKET = "media";
const PRIVATE_BUCKET = "private-files";

// ── Sanity fetch ──
async function groq<T = any>(query: string): Promise<T> {
  const url = `https://${PROJECT}.api.sanity.io/v2024-01-01/data/query/${DATASET}?query=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sanity query failed ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { result: T };
  return json.result;
}

const NOT_DRAFT = `!(_id in path("drafts.**"))`;

// ── Ảnh / file Sanity -> storage ──
type AssetRef = { _ref?: string; _id?: string; url?: string };

/** image-<hash>-<w>x<h>-<ext>  |  file-<hash>-<ext> */
function parseAssetRef(ref: string) {
  const img = /^image-([a-f0-9]+)-(\d+)x(\d+)-([a-z0-9]+)$/i.exec(ref);
  if (img) {
    const [, hash, w, h, ext] = img;
    return {
      kind: "image" as const,
      hash,
      ext,
      width: Number(w),
      height: Number(h),
      cdnUrl: `https://cdn.sanity.io/images/${PROJECT}/${DATASET}/${hash}-${w}x${h}.${ext}`,
    };
  }
  const file = /^file-([a-f0-9]+)-([a-z0-9]+)$/i.exec(ref);
  if (file) {
    const [, hash, ext] = file;
    return { kind: "file" as const, hash, ext, cdnUrl: `https://cdn.sanity.io/files/${PROJECT}/${DATASET}/${hash}.${ext}` };
  }
  return null;
}

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml",
  avif: "image/avif", pdf: "application/pdf", zip: "application/zip",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

type Sb = import("@supabase/supabase-js").SupabaseClient;
let sb: Sb | null = null;
let toPublicUrl: (u: string) => string = (u) => u;

function publicBase(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "https://sb.nguyenducquang.website").replace(/\/$/, "");
}

const assetStats = { planned: 0, uploaded: 0, reused: 0, failed: 0, reachable: 0, unreachable: 0, failures: [] as string[] };
const assetCache = new Map<string, Promise<string | null>>();

/** Trả URL public trên bucket media cho asset ảnh Sanity (upload nếu cần). */
function migrateImage(ref: string | undefined, alt?: string): Promise<string | null> {
  if (!ref) return Promise.resolve(null);
  if (!assetCache.has(ref)) assetCache.set(ref, doMigrateAsset(ref, MEDIA_BUCKET, alt));
  return assetCache.get(ref)!;
}

async function doMigrateAsset(ref: string, bucket: string, alt?: string): Promise<string | null> {
  const a = parseAssetRef(ref);
  if (!a) {
    assetStats.failed++;
    assetStats.failures.push(`ref không hợp lệ: ${ref}`);
    return null;
  }
  assetStats.planned++;
  const objectPath = `sanity/${a.hash}.${a.ext}`;
  const targetUrl = `${publicBase()}/storage/v1/object/public/${bucket}/${objectPath}`;
  if (SKIP_IMAGES) return a.cdnUrl;

  if (DRY) {
    // Kiểm tra ảnh gốc còn tải được (không tải về).
    try {
      const r = await fetch(a.cdnUrl, { method: "HEAD" });
      if (r.ok) assetStats.reachable++;
      else {
        assetStats.unreachable++;
        assetStats.failures.push(`${r.status} ${a.cdnUrl}`);
      }
    } catch (e: any) {
      assetStats.unreachable++;
      assetStats.failures.push(`${e?.message} ${a.cdnUrl}`);
    }
    return bucket === MEDIA_BUCKET ? targetUrl : objectPath;
  }

  const client = sb!;
  // Đã có trong bảng media -> dùng lại
  const { data: existing } = await client.from("media").select("url, path").eq("source_url", a.cdnUrl).maybeSingle();
  if (existing) {
    assetStats.reused++;
    return bucket === MEDIA_BUCKET ? (existing.url as string) : (existing.path as string);
  }
  try {
    const res = await fetch(a.cdnUrl);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const contentType = res.headers.get("content-type") || MIME[a.ext.toLowerCase()] || "application/octet-stream";
    const { error: upErr } = await client.storage.from(bucket).upload(objectPath, buf, {
      contentType,
      upsert: true,
      cacheControl: "31536000",
    });
    if (upErr) throw upErr;
    let url: string | null = null;
    if (bucket === MEDIA_BUCKET) {
      url = toPublicUrl(client.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl);
    }
    const { error: mErr } = await client.from("media").upsert(
      {
        bucket,
        path: objectPath,
        url,
        mime: contentType,
        width: a.kind === "image" ? a.width : null,
        height: a.kind === "image" ? a.height : null,
        alt: alt || null,
        size: buf.length,
        created_by: "migration",
        source_url: a.cdnUrl,
      },
      { onConflict: "bucket,path" },
    );
    if (mErr) throw mErr;
    assetStats.uploaded++;
    return bucket === MEDIA_BUCKET ? url : objectPath;
  } catch (e: any) {
    assetStats.failed++;
    assetStats.failures.push(`${a.cdnUrl}: ${e?.message || e}`);
    return null;
  }
}

// ── Portable Text -> TipTap JSON ──
type PTSpan = { _type: "span"; text?: string; marks?: string[] };
type PTBlock = {
  _type: string;
  _key?: string;
  style?: string;
  listItem?: "bullet" | "number" | string;
  level?: number;
  children?: PTSpan[];
  markDefs?: Array<{ _key: string; _type: string; href?: string; [k: string]: any }>;
  [k: string]: any;
};

const warnings: string[] = [];

function convertSpans(block: PTBlock, docLabel: string): JSONContent[] {
  const defs = new Map((block.markDefs || []).map((d) => [d._key, d]));
  const out: JSONContent[] = [];
  for (const child of block.children || []) {
    if (child._type !== "span") {
      warnings.push(`${docLabel}: inline type lạ "${child._type}" bị bỏ qua`);
      continue;
    }
    const raw = normalizeDashes(child.text || "");
    if (!raw) continue;
    const marks: JSONContent["marks"] = [];
    for (const m of child.marks || []) {
      if (m === "strong") marks.push({ type: "bold" });
      else if (m === "em") marks.push({ type: "italic" });
      else if (m === "code") marks.push({ type: "code" });
      else if (m === "underline") marks.push({ type: "underline" });
      else if (m === "strike-through") marks.push({ type: "strike" });
      else if (defs.has(m)) {
        const def = defs.get(m)!;
        if (def._type === "link" && def.href) marks.push({ type: "link", attrs: { href: def.href } });
        else warnings.push(`${docLabel}: markDef "${def._type}" không hỗ trợ`);
      } else warnings.push(`${docLabel}: mark "${m}" không có định nghĩa`);
    }
    const parts = raw.split("\n");
    parts.forEach((p, i) => {
      if (i > 0) out.push({ type: "hardBreak" });
      if (p) out.push(marks.length ? { type: "text", text: p, marks } : { type: "text", text: p });
    });
  }
  return out;
}

const LIST_MARKER = /^\s*(?:([-*•])|(\d{1,2})[.)])\s+/;

/** Tách mảng inline theo hardBreak thành các dòng. */
function splitLines(inline: JSONContent[]): JSONContent[][] {
  const lines: JSONContent[][] = [[]];
  for (const n of inline) {
    if (n.type === "hardBreak") lines.push([]);
    else lines[lines.length - 1].push(n);
  }
  return lines;
}

function joinLines(lines: JSONContent[][]): JSONContent[] {
  const out: JSONContent[] = [];
  lines.forEach((l, i) => {
    if (i > 0) out.push({ type: "hardBreak" });
    out.push(...l);
  });
  return out;
}

/** Dòng bắt đầu bằng "- ", "• ", "1. " -> loại list + dòng đã bỏ ký hiệu. */
function lineListType(line: JSONContent[]): { kind: "bulletList" | "orderedList"; line: JSONContent[]; start?: number } | null {
  const first = line[0];
  if (!first || first.type !== "text" || !first.text) return null;
  const m = LIST_MARKER.exec(first.text);
  if (!m) return null;
  const rest = first.text.slice(m[0].length);
  const stripped = rest ? [{ ...first, text: rest }, ...line.slice(1)] : line.slice(1);
  if (stripped.length === 0) return null;
  return m[1] ? { kind: "bulletList", line: stripped } : { kind: "orderedList", line: stripped, start: Number(m[2]) };
}

/**
 * Dữ liệu cũ viết list dạng text ("- a\n- b") trong 1 paragraph. Tách thành paragraph + list thật.
 * Trả về danh sách block.
 */
function paragraphsAndLists(inline: JSONContent[]): JSONContent[] {
  const lines = splitLines(inline);
  if (lines.length === 1 && !lineListType(lines[0])) return [inline.length ? { type: "paragraph", content: inline } : { type: "paragraph" }];
  const blocks: JSONContent[] = [];
  let pending: JSONContent[][] = [];
  const flushPara = () => {
    while (pending.length && pending[pending.length - 1].length === 0) pending.pop();
    while (pending.length && pending[0].length === 0) pending.shift();
    if (pending.length) blocks.push({ type: "paragraph", content: joinLines(pending) });
    pending = [];
  };
  let list: JSONContent | null = null;
  for (const line of lines) {
    const li = lineListType(line);
    if (li) {
      flushPara();
      if (!list || list.type !== li.kind) {
        list = { type: li.kind, ...(li.kind === "orderedList" && li.start && li.start !== 1 ? { attrs: { start: li.start } } : {}), content: [] };
        blocks.push(list);
      }
      list.content!.push({ type: "listItem", content: [{ type: "paragraph", content: li.line }] });
    } else {
      if (line.length === 0 && list) continue; // dòng trống giữa list
      list = null;
      pending.push(line);
    }
  }
  flushPara();
  return blocks.length ? blocks : [{ type: "paragraph" }];
}

function textBlocks(block: PTBlock, docLabel: string): JSONContent[] {
  const content = convertSpans(block, docLabel);
  const style = block.style || "normal";
  if (style === "normal") return paragraphsAndLists(content);
  const headingLevel = style === "h1" || style === "h2" ? 2 : style === "h3" ? 3 : /^h[4-6]$/.test(style) ? 4 : 0;
  if (headingLevel) {
    // Heading cũ đôi khi chứa cả nội dung sau dấu xuống dòng -> dòng đầu là heading, phần còn lại thành block thường.
    const lines = splitLines(content);
    const head = lines[0];
    const rest = lines.slice(1);
    const out: JSONContent[] = [{ type: "heading", attrs: { level: headingLevel }, content: head }];
    if (rest.some((l) => l.length)) out.push(...paragraphsAndLists(joinLines(rest)));
    return out;
  }
  if (style === "blockquote") return [{ type: "blockquote", content: paragraphsAndLists(content) }];
  warnings.push(`${docLabel}: style "${style}" -> paragraph`);
  return paragraphsAndLists(content);
}

function textBlock(block: PTBlock, docLabel: string): JSONContent {
  const content = convertSpans(block, docLabel);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

/** Gom các block listItem liên tiếp thành bulletList/orderedList lồng nhau theo level. */
function buildList(items: PTBlock[], docLabel: string): JSONContent {
  const listType = (b: PTBlock) => (b.listItem === "number" ? "orderedList" : "bulletList");
  const root: JSONContent = { type: listType(items[0]), content: [] };
  const stack: Array<{ list: JSONContent; level: number }> = [{ list: root, level: items[0].level || 1 }];
  for (const item of items) {
    const level = item.level || 1;
    const li: JSONContent = { type: "listItem", content: [textBlock({ ...item, style: "normal" }, docLabel)] };
    while (stack.length > 1 && level < stack[stack.length - 1].level) stack.pop();
    let top = stack[stack.length - 1];
    if (level > top.level) {
      const parentItems = top.list.content!;
      const lastLi = parentItems[parentItems.length - 1];
      const nested: JSONContent = { type: listType(item), content: [] };
      if (lastLi) lastLi.content!.push(nested);
      else parentItems.push({ type: "listItem", content: [{ type: "paragraph" }, nested] });
      stack.push({ list: nested, level });
      top = stack[stack.length - 1];
    } else if (top.list.type !== listType(item) && stack.length === 1) {
      // đổi loại list ở cùng cấp gốc: hiếm, giữ nguyên list hiện tại
    }
    top.list.content!.push(li);
  }
  return root;
}

async function ptToTiptap(body: PTBlock[] | undefined, docLabel: string): Promise<JSONContent> {
  const content: JSONContent[] = [];
  const blocks = Array.isArray(body) ? body : [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b._type === "block" && b.listItem) {
      const group: PTBlock[] = [b];
      while (i + 1 < blocks.length && blocks[i + 1]._type === "block" && blocks[i + 1].listItem) group.push(blocks[++i]);
      content.push(buildList(group, docLabel));
      continue;
    }
    if (b._type === "block") {
      content.push(...textBlocks(b, docLabel));
      continue;
    }
    if (b._type === "image") {
      const src = await migrateImage(b.asset?._ref, b.alt);
      if (src) content.push({ type: "image", attrs: { src, alt: normalizeDashes(b.alt || ""), caption: b.caption ? normalizeDashes(b.caption) : null } });
      else warnings.push(`${docLabel}: ảnh body không chuyển được (${b.asset?._ref})`);
      continue;
    }
    if (b._type === "externalImage") {
      if (!b.url) continue;
      content.push({
        type: "image",
        attrs: {
          src: b.url,
          alt: normalizeDashes(b.alt || ""),
          caption: b.caption ? normalizeDashes(b.caption) : null,
          credit: b.credit ? normalizeDashes(b.credit) : null,
        },
      });
      continue;
    }
    if (b._type === "tableBlock") {
      const headers: string[] = Array.isArray(b.headers) ? b.headers : [];
      const rows: Array<{ cells?: string[] }> = Array.isArray(b.rows) ? b.rows : [];
      if (rows.length === 0 && headers.length === 0) continue;
      const cell = (type: "tableHeader" | "tableCell", text: string): JSONContent => ({
        type,
        content: [text ? { type: "paragraph", content: [{ type: "text", text: normalizeDashes(text) }] } : { type: "paragraph" }],
      });
      const width = Math.max(headers.length, ...rows.map((r) => (r.cells || []).length));
      const pad = (arr: string[]) => Array.from({ length: width }, (_, k) => String(arr[k] ?? ""));
      const tableRows: JSONContent[] = [];
      if (headers.length) tableRows.push({ type: "tableRow", content: pad(headers).map((h) => cell("tableHeader", h)) });
      for (const r of rows) tableRows.push({ type: "tableRow", content: pad(r.cells || []).map((c) => cell("tableCell", c)) });
      content.push({ type: "table", content: tableRows });
      if (b.caption) {
        content.push({ type: "paragraph", content: [{ type: "text", text: normalizeDashes(String(b.caption)), marks: [{ type: "italic" }] }] });
      }
      continue;
    }
    warnings.push(`${docLabel}: block type "${b._type}" không hỗ trợ, bỏ qua`);
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

// ── Đối soát ──
type Recon = {
  slug: string;
  title: string;
  ptBlocks: number;
  ptHeadings: number;
  tiptapHeadings: number;
  ptImages: number;
  tiptapImages: number;
  ptTables: number;
  tiptapTables: number;
  ptLinks: number;
  tiptapLinks: number;
  ptChars: number;
  textChars: number;
  tiptapLists: number;
  ok: boolean;
};

function countTiptap(json: JSONContent) {
  let images = 0, tables = 0, links = 0, lists = 0;
  const walk = (n: JSONContent) => {
    if (n.type === "bulletList" || n.type === "orderedList") lists++;
    if (n.type === "image") images++;
    if (n.type === "table") tables++;
    if (n.marks?.some((m) => m.type === "link")) links++;
    (n.content || []).forEach(walk);
  };
  walk(json);
  return { images, tables, links, lists };
}

function reconcile(slug: string, title: string, body: PTBlock[] | undefined, json: JSONContent): Recon {
  const blocks = Array.isArray(body) ? body : [];
  const ptHeadings = blocks.filter((b) => b._type === "block" && /^h[1-6]$/.test(b.style || "")).length;
  const ptImages = blocks.filter((b) => b._type === "image" || b._type === "externalImage").length;
  const ptTables = blocks.filter((b) => b._type === "tableBlock").length;
  let ptLinks = 0;
  let ptChars = 0;
  for (const b of blocks) {
    if (b._type !== "block") continue;
    const linkKeys = new Set((b.markDefs || []).filter((d) => d._type === "link").map((d) => d._key));
    const full = (b.children || []).map((c) => normalizeDashes(c.text || "")).join("");
    // list text ("- a") được đổi thành list thật -> bỏ ký hiệu đầu dòng khi so sánh
    ptChars += full.split("\n").map((l) => l.replace(LIST_MARKER, "")).join("").replace(/\s/g, "").length;
    for (const c of b.children || []) {
      if ((c.marks || []).some((m) => linkKeys.has(m))) ptLinks++;
    }
  }
  for (const b of blocks) {
    if (b._type !== "tableBlock") continue;
    for (const h of b.headers || []) ptChars += normalizeDashes(String(h)).replace(/\s/g, "").length;
    for (const r of b.rows || []) for (const c of r.cells || []) ptChars += normalizeDashes(String(c)).replace(/\s/g, "").length;
    if (b.caption) ptChars += normalizeDashes(String(b.caption)).replace(/\s/g, "").length;
  }
  const tt = countTiptap(json);
  // Heading trong TipTap: đếm mọi heading (extractHeadings chỉ lấy H2/H3 cho TOC).
  let tiptapHeadings = 0;
  const walkH = (n: JSONContent) => {
    if (n.type === "heading") tiptapHeadings++;
    (n.content || []).forEach(walkH);
  };
  walkH(json);
  const text = contentToText(json).replace(/\s/g, "").replace(/\|/g, "");
  const r: Recon = {
    slug,
    title,
    ptBlocks: blocks.length,
    ptHeadings,
    tiptapHeadings,
    ptImages,
    tiptapImages: tt.images,
    ptTables,
    tiptapTables: tt.tables,
    ptLinks,
    tiptapLinks: tt.links,
    ptChars,
    textChars: text.length,
    tiptapLists: tt.lists,
    ok: false,
  };
  r.ok =
    r.ptHeadings === r.tiptapHeadings &&
    r.ptImages === r.tiptapImages &&
    r.ptTables === r.tiptapTables &&
    r.ptLinks === r.tiptapLinks &&
    Math.abs(r.ptChars - r.textChars) <= Math.max(5, r.ptChars * 0.01);
  return r;
}

// ── Ghi preview / DB ──
function writePreview(rel: string, data: unknown) {
  const file = path.join(PREVIEW_DIR, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data, null, 2));
}

async function upsertBySanityId(table: string, rows: Record<string, any>[]) {
  if (DRY || rows.length === 0) return { count: rows.length, errors: [] as string[] };
  const errors: string[] = [];
  let count = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50);
    const { error, data } = await sb!.from(table).upsert(chunk, { onConflict: "sanity_id" }).select("id");
    if (error) {
      // thử từng dòng để biết dòng nào lỗi
      for (const row of chunk) {
        const { error: e1 } = await sb!.from(table).upsert(row, { onConflict: "sanity_id" });
        if (e1) errors.push(`${table} ${row.sanity_id}: ${e1.message}`);
        else count++;
      }
    } else count += data?.length || 0;
  }
  return { count, errors };
}

const nonEmpty = (s: unknown) => (typeof s === "string" && s.trim() ? normalizeDashes(s.trim()) : null);
const arr = (a: unknown) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").map((x) => normalizeDashes(x)) : []);

// ── Từng loại nội dung ──
async function migratePosts() {
  const docs = await groq<any[]>(`*[_type == "post" && ${NOT_DRAFT}] | order(publishedAt desc)`);
  let existing = new Map<string, { view_count: number; like_count: number }>();
  if (!DRY) {
    const { data } = await sb!.from("posts").select("sanity_id, view_count, like_count").not("sanity_id", "is", null);
    existing = new Map((data || []).map((r: any) => [r.sanity_id, { view_count: r.view_count, like_count: r.like_count }]));
  }
  const now = Date.now();
  const rows: Record<string, any>[] = [];
  const recons: Recon[] = [];
  const slugs = new Set<string>();
  for (const d of docs) {
    const slug = d.slug?.current;
    if (!slug) {
      warnings.push(`post ${d._id}: thiếu slug, bỏ qua`);
      continue;
    }
    if (slugs.has(slug)) warnings.push(`post ${d._id}: slug trùng "${slug}"`);
    slugs.add(slug);
    const json = await ptToTiptap(d.body, `post:${slug}`);
    const prepared = prepareContent(json);
    const cover = d.coverImage?.asset?._ref ? await migrateImage(d.coverImage.asset._ref, d.title) : null;
    const publishedAt = d.publishedAt || d._createdAt;
    const ex = existing.get(d._id);
    const row = {
      sanity_id: d._id,
      slug,
      title: normalizeDashes(d.title || slug),
      excerpt: nonEmpty(d.excerpt),
      category: d.category || null,
      tags: arr(d.tags),
      cover_url: cover,
      cover_alt: d.coverImage?.alt ? normalizeDashes(d.coverImage.alt) : normalizeDashes(d.title || ""),
      seo_title: nonEmpty(d.seoTitle),
      seo_description: nonEmpty(d.seoDescription),
      content_json: prepared.json,
      content_html: prepared.html,
      content_text: prepared.text,
      read_time: typeof d.readTime === "number" && d.readTime > 0 ? Math.round(d.readTime) : prepared.readTime,
      featured: !!d.featured,
      featured_order: typeof d.featuredOrder === "number" ? d.featuredOrder : null,
      status: publishedAt && new Date(publishedAt).getTime() > now ? "scheduled" : "published",
      published_at: publishedAt,
      created_at: d._createdAt,
      view_count: Math.max(ex?.view_count || 0, Number(d.viewCount) || 0),
      like_count: Math.max(ex?.like_count || 0, Number(d.likeCount) || 0),
    };
    rows.push(row);
    const rec = reconcile(slug, row.title, d.body, prepared.json!);
    recons.push(rec);
    writePreview(`posts/${slug}.json`, {
      ...row,
      toc: extractHeadings(prepared.json),
      reconcile: rec,
    });
    writePreview(`posts/${slug}.html`, `<!doctype html><meta charset="utf-8"><title>${row.title}</title><article class="prose-ndq">\n${prepared.html}\n</article>`);
  }
  const res = await upsertBySanityId("posts", rows);
  return { total: docs.length, written: res.count, errors: res.errors, recons };
}

async function migrateCaseStudies() {
  const docs = await groq<any[]>(`*[_type == "caseStudy" && ${NOT_DRAFT}] | order(order asc)`);
  const rows: Record<string, any>[] = [];
  for (const d of docs) {
    const slug = d.slug?.current || d._id;
    const json = d.body ? await ptToTiptap(d.body, `caseStudy:${slug}`) : null;
    const prepared = json ? prepareContent(json) : { json: null, html: null, text: null };
    rows.push({
      sanity_id: d._id,
      slug,
      title: normalizeDashes(d.title || slug),
      brand: nonEmpty(d.brand),
      cover_url: d.coverImage?.asset?._ref ? await migrateImage(d.coverImage.asset._ref, d.title) : null,
      platforms: arr(d.platforms),
      category: d.category || null,
      role: nonEmpty(d.role),
      headline: nonEmpty(d.headline),
      headline_label: nonEmpty(d.headlineLabel),
      description: nonEmpty(d.description),
      award: nonEmpty(d.award),
      tags: arr(d.tags),
      sort_order: typeof d.order === "number" ? d.order : 0,
      featured: !!d.featured,
      published: true,
      content_json: prepared.json,
      content_html: prepared.html,
      content_text: prepared.text,
      created_at: d._createdAt,
    });
  }
  writePreview("case_studies.json", rows);
  const res = await upsertBySanityId("case_studies", rows);
  return { total: docs.length, written: res.count, errors: res.errors };
}

async function migrateProducts() {
  const docs = await groq<any[]>(`*[_type == "product" && ${NOT_DRAFT}] | order(order asc)`);
  const rows: Record<string, any>[] = [];
  for (const d of docs) {
    const slug = d.slug?.current || d._id;
    const json = d.longDescription ? await ptToTiptap(d.longDescription, `product:${slug}`) : null;
    const prepared = json ? prepareContent(json) : { json: null, html: null };
    const mockups: string[] = [];
    for (const m of d.mockupImages || []) {
      const u = await migrateImage(m?.asset?._ref, d.title);
      if (u) mockups.push(u);
    }
    let masterPath: string | null = null;
    if (d.masterFile?.asset?._ref) {
      masterPath = (await doMigrateAsset(d.masterFile.asset._ref, PRIVATE_BUCKET)) || null;
    }
    const preview = d.previewFile?.asset?._ref ? await doMigrateAsset(d.previewFile.asset._ref, MEDIA_BUCKET) : null;
    rows.push({
      sanity_id: d._id,
      slug,
      title: normalizeDashes(d.title || slug),
      short_description: nonEmpty(d.shortDescription),
      content_json: prepared.json,
      content_html: prepared.html,
      bullets: arr(d.bullets),
      price: Number(d.price) || 0,
      sort_order: typeof d.order === "number" ? d.order : 0,
      active: d.active !== false,
      category: d.category || null,
      cover_url: d.coverImage?.asset?._ref ? await migrateImage(d.coverImage.asset._ref, d.title) : null,
      mockup_urls: mockups,
      master_file_path: masterPath,
      master_file_name: masterPath ? `${slug}.${masterPath.split(".").pop()}` : null,
      preview_file_url: preview,
      created_at: d._createdAt,
    });
  }
  writePreview("products.json", rows);
  const res = await upsertBySanityId("products", rows);

  // productReview (review admin nhập) -> product_testimonials
  const reviews = await groq<any[]>(`*[_type == "productReview" && ${NOT_DRAFT}]`);
  let reviewRes = { count: 0, errors: [] as string[] };
  if (reviews.length) {
    const idMap = new Map<string, string>();
    if (!DRY) {
      const { data } = await sb!.from("products").select("id, sanity_id");
      for (const p of data || []) idMap.set(p.sanity_id as string, p.id as string);
    }
    const rrows = [];
    for (const r of reviews) {
      const pid = idMap.get(r.product?._ref) || (DRY ? r.product?._ref : null);
      if (!pid) continue;
      rrows.push({
        sanity_id: r._id,
        product_id: pid,
        reviewer_name: normalizeDashes(r.reviewerName || "Khách hàng"),
        reviewer_role: nonEmpty(r.reviewerRole),
        reviewer_avatar: r.reviewerAvatar?.asset?._ref ? await migrateImage(r.reviewerAvatar.asset._ref) : null,
        rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
        content: normalizeDashes(r.content || ""),
        verified: !!r.verified,
        featured: !!r.featured,
        review_date: r.date || r._createdAt,
      });
    }
    writePreview("product_testimonials.json", rrows);
    reviewRes = await upsertBySanityId("product_testimonials", rrows);
  }
  return { total: docs.length, written: res.count, errors: [...res.errors, ...reviewRes.errors], reviews: reviews.length };
}

async function migrateSimple() {
  const out: Record<string, any> = {};
  const testimonials = await groq<any[]>(`*[_type == "testimonial" && ${NOT_DRAFT}] | order(order asc)`);
  const tRows = [];
  for (const d of testimonials) {
    tRows.push({
      sanity_id: d._id,
      name: normalizeDashes(d.name || ""),
      role: nonEmpty(d.role),
      company: d.company && d.company.trim() !== "—" ? nonEmpty(d.company) : null,
      avatar_url: d.avatar?.asset?._ref ? await migrateImage(d.avatar.asset._ref, d.name) : null,
      content: normalizeDashes(d.content || ""),
      rating: Math.min(5, Math.max(1, Number(d.rating) || 5)),
      sort_order: typeof d.order === "number" ? d.order : 0,
      published: true,
      created_at: d._createdAt,
    });
  }
  writePreview("testimonials.json", tRows);
  out.testimonials = { total: testimonials.length, ...(await upsertBySanityId("testimonials", tRows)) };

  const brands = await groq<any[]>(`*[_type == "brand" && ${NOT_DRAFT}] | order(order asc)`);
  const bRows = [];
  for (const d of brands) {
    bRows.push({
      sanity_id: d._id,
      name: normalizeDashes(d.name || ""),
      logo_url: d.logo?.asset?._ref ? await migrateImage(d.logo.asset._ref, d.name) : null,
      url: d.url || null,
      sort_order: typeof d.order === "number" ? d.order : 0,
      featured: d.featured !== false,
      created_at: d._createdAt,
    });
  }
  writePreview("brands.json", bRows);
  out.brands = { total: brands.length, ...(await upsertBySanityId("brands", bRows)) };

  const timeline = await groq<any[]>(`*[_type == "timeline" && ${NOT_DRAFT}] | order(order asc)`);
  const tlRows = timeline.map((d) => ({
    sanity_id: d._id,
    year: normalizeDashes(d.year || ""),
    title: normalizeDashes(d.title || "").replace(/\s{2,}/g, " "),
    description: nonEmpty(d.description),
    current: !!d.current,
    sort_order: typeof d.order === "number" ? d.order : 0,
    created_at: d._createdAt,
  }));
  writePreview("timeline_items.json", tlRows);
  out.timeline = { total: timeline.length, ...(await upsertBySanityId("timeline_items", tlRows)) };

  const vouchers = await groq<any[]>(`*[_type == "voucher" && ${NOT_DRAFT}]`);
  const vRows = vouchers.map((d) => ({
    sanity_id: d._id,
    code: String(d.code || "").toUpperCase(),
    display_name: nonEmpty(d.displayName),
    description: nonEmpty(d.description),
    type: d.type === "fixed" ? "fixed" : "percent",
    value: Number(d.value) || 0,
    visibility: d.visibility === "public" ? "public" : "private",
    active: d.active !== false,
    expires_at: d.expiresAt || null,
    max_uses: typeof d.maxUses === "number" ? d.maxUses : null,
    used_count: Number(d.usedCount) || 0,
    min_order_value: typeof d.minOrderValue === "number" ? d.minOrderValue : null,
    internal_note: d.internalNote || null,
    created_at: d.createdAt || d._createdAt,
  }));
  writePreview("vouchers.json", vRows);
  out.vouchers = { total: vouchers.length, ...(await upsertBySanityId("vouchers", vRows)) };
  return out;
}

async function migrateSettings() {
  const s = await groq<any>(`*[_type == "settings" && ${NOT_DRAFT}][0]`);
  if (!s) return { total: 0 };
  const social: Record<string, string> = {};
  if (s.linkedin) social.linkedin = s.linkedin;
  const row = {
    id: 1,
    name: s.name || "Nguyễn Đức Quảng",
    alt_names: ["Đức Quảng", "Quảng UpBase", "Nguyen Duc Quang", "Duc Quang Nguyen", "Kai"],
    tagline: nonEmpty(s.tagline),
    hero_title: nonEmpty(s.heroTitle),
    hero_subtitle: nonEmpty(s.heroSubtitle),
    email: s.email || null,
    zalo: s.zalo || null,
    photo_url: s.photo?.asset?._ref ? await migrateImage(s.photo.asset._ref, s.name) : null,
    cv_file_url: s.cvFile?.asset?._ref ? await doMigrateAsset(s.cvFile.asset._ref, MEDIA_BUCKET) : null,
    available_for_work: s.availableForWork !== false,
    social_links: social,
  };
  writePreview("site_settings.json", row);
  if (!DRY) {
    const { error } = await sb!.from("site_settings").upsert(row, { onConflict: "id" });
    if (error) return { total: 1, errors: [error.message] };
  }
  return { total: 1, written: 1 };
}

/** comments.post_sanity_id / order_items.product_sanity_id / product_reviews.product_sanity_id: Sanity _id -> uuid mới. */
async function relink() {
  if (DRY || NO_RELINK) return { skipped: true };
  const result: Record<string, number> = {};
  const { data: posts } = await sb!.from("posts").select("id, sanity_id").not("sanity_id", "is", null);
  let n = 0;
  for (const p of posts || []) {
    const { data } = await sb!.from("comments").update({ post_sanity_id: p.id }).eq("post_sanity_id", p.sanity_id).select("id");
    n += data?.length || 0;
  }
  result.comments = n;
  const { data: products } = await sb!.from("products").select("id, sanity_id").not("sanity_id", "is", null);
  let oi = 0, pr = 0;
  for (const p of products || []) {
    const { data: a } = await sb!.from("order_items").update({ product_sanity_id: p.id }).eq("product_sanity_id", p.sanity_id).select("id");
    oi += a?.length || 0;
    const { data: b } = await sb!.from("product_reviews").update({ product_sanity_id: p.id }).eq("product_sanity_id", p.sanity_id).select("id");
    pr += b?.length || 0;
  }
  result.order_items = oi;
  result.product_reviews = pr;
  return result;
}

// ── Main ──
async function main() {
  console.log(`Sanity ${PROJECT}/${DATASET} -> ${DRY ? "DRY RUN (không ghi DB)" : "Postgres"}${SKIP_IMAGES ? " [skip images]" : ""}`);
  if (!DRY) {
    const admin = await import("../src/lib/supabase/admin");
    sb = admin.getSupabaseAdmin();
    toPublicUrl = admin.toPublicSupabaseUrl;
    // kiểm tra bảng đã có (migration 0009 đã chạy)
    const { error } = await sb.from("posts").select("id", { head: true, count: "exact" });
    if (error) throw new Error(`Không đọc được bảng posts (đã chạy migration 0009 chưa?): ${error.message}`);
  }
  fs.rmSync(PREVIEW_DIR, { recursive: true, force: true });
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  const report: Record<string, any> = {};
  if (want("posts")) report.posts = await migratePosts();
  if (want("case_studies")) report.case_studies = await migrateCaseStudies();
  if (want("products")) report.products = await migrateProducts();
  if (want("simple")) report.simple = await migrateSimple();
  if (want("settings")) report.settings = await migrateSettings();
  if (want("relink")) report.relink = await relink();

  // ── Báo cáo ──
  const recons: Recon[] = report.posts?.recons || [];
  if (recons.length) {
    console.log("\nĐối soát bài viết (PT = Portable Text gốc, TT = TipTap):");
    console.log("slug".padEnd(58), "head PT/TT", "img PT/TT", "tbl PT/TT", "link PT/TT", "chars PT/TT", "ok");
    for (const r of recons) {
      console.log(
        r.slug.slice(0, 57).padEnd(58),
        `${r.ptHeadings}/${r.tiptapHeadings}`.padEnd(10),
        `${r.ptImages}/${r.tiptapImages}`.padEnd(9),
        `${r.ptTables}/${r.tiptapTables}`.padEnd(9),
        `${r.ptLinks}/${r.tiptapLinks}`.padEnd(10),
        `${r.ptChars}/${r.textChars}`.padEnd(11),
        r.ok ? "OK" : "LECH",
      );
    }
    const sum = (k: keyof Recon) => recons.reduce((a, r) => a + (Number(r[k]) || 0), 0);
    console.log(
      `\nTổng ${recons.length} bài | heading ${sum("ptHeadings")}/${sum("tiptapHeadings")} | ảnh body ${sum("ptImages")}/${sum("tiptapImages")} | bảng ${sum("ptTables")}/${sum("tiptapTables")} | link ${sum("ptLinks")}/${sum("tiptapLinks")} | list tạo mới ${sum("tiptapLists")} | lệch: ${recons.filter((r) => !r.ok).length}`,
    );
  }
  const summary = {
    mode: DRY ? "dry-run" : "apply",
    at: new Date().toISOString(),
    posts: report.posts ? { total: report.posts.total, written: report.posts.written, errors: report.posts.errors, mismatched: recons.filter((r) => !r.ok).map((r) => r.slug) } : undefined,
    case_studies: report.case_studies,
    products: report.products,
    simple: report.simple,
    settings: report.settings,
    relink: report.relink,
    assets: assetStats,
    warnings,
  };
  writePreview("summary.json", summary);
  if (recons.length) writePreview("reconcile.json", recons);
  console.log("\nẢnh/file Sanity:", JSON.stringify({ ...assetStats, failures: assetStats.failures.length }));
  for (const [k, v] of Object.entries({ case_studies: report.case_studies, products: report.products, settings: report.settings })) {
    if (v) console.log(`${k}:`, JSON.stringify(v));
  }
  if (report.simple) console.log("simple:", JSON.stringify(report.simple));
  if (report.relink) console.log("relink:", JSON.stringify(report.relink));
  if (warnings.length) console.log(`\n${warnings.length} cảnh báo (xem tmp/migrate-preview/summary.json). Ví dụ:`, warnings.slice(0, 5));
  if (assetStats.failures.length) console.log("Lỗi ảnh:", assetStats.failures.slice(0, 10));
  console.log(`\nPreview: ${path.relative(process.cwd(), PREVIEW_DIR)}/`);
  const hasErrors =
    (report.posts?.errors?.length || 0) + (report.case_studies?.errors?.length || 0) + (report.products?.errors?.length || 0) > 0;
  if (hasErrors) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
