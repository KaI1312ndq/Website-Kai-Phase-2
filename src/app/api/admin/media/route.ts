import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, jsonError } from "@/lib/cms/guard";
import { deleteMedia } from "@/lib/cms/media";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * GET    /api/admin/media?q=&bucket=media|private-files&kind=image&page=1&pageSize=48
 * PATCH  /api/admin/media  { id, alt }
 * DELETE /api/admin/media?id=<uuid>
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(sp.get("pageSize")) || 48));
  const q = (sp.get("q") || "").replace(/[,()%*\\]/g, " ").trim().slice(0, 100);
  const bucket = sp.get("bucket") === "private-files" ? "private-files" : "media";

  let query = getSupabaseAdmin()
    .from("media")
    .select("id, bucket, path, url, mime, size, alt, width, height, created_at", { count: "exact" })
    .eq("bucket", bucket)
    .order("created_at", { ascending: false });
  if (q) query = query.or(`path.ilike.*${q}*,alt.ilike.*${q}*`);
  if (sp.get("kind") === "image") query = query.like("mime", "image/%");
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) return jsonError(error.message, 500);
  return NextResponse.json({ items: data || [], total: count || 0, page, pageSize });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const body = await req.json().catch(() => null);
  if (!body || !isUuid(body.id)) return jsonError("ID không hợp lệ");
  const alt = typeof body.alt === "string" ? body.alt.trim().slice(0, 300) : null;
  const { error } = await getSupabaseAdmin().from("media").update({ alt: alt || null }).eq("id", body.id);
  if (error) return jsonError(error.message, 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const id = req.nextUrl.searchParams.get("id");
  if (!isUuid(id)) return jsonError("ID không hợp lệ");
  try {
    await deleteMedia(id!);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Lỗi xoá file", 500);
  }
}
