import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, jsonError } from "@/lib/cms/guard";
import { getResource, type ResourceConfig } from "@/lib/cms/resources";
import { buildRow, friendlyDbError } from "@/lib/cms/server";
import { revalidateResource } from "@/lib/cms/revalidate";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/queries";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ resource: string; id: string }> };

async function resolve(ctx: Ctx): Promise<{ cfg: ResourceConfig; id: string | number } | NextResponse> {
  const { resource, id } = await ctx.params;
  const cfg = getResource(resource);
  if (!cfg) return jsonError("Không có loại nội dung này", 404);
  if (cfg.singleton) return { cfg, id: 1 };
  if (!isUuid(id)) return jsonError("ID không hợp lệ", 400);
  return { cfg, id };
}

/** Bỏ cột tsvector khỏi dữ liệu trả về */
function strip(row: Record<string, unknown> | null) {
  if (!row) return row;
  const { search: _search, ...rest } = row;
  void _search;
  return rest;
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const r = await resolve(ctx);
  if (r instanceof NextResponse) return r;

  const { data, error } = await getSupabaseAdmin().from(r.cfg.table).select("*").eq("id", r.id).maybeSingle();
  if (error) return jsonError(error.message, 500);
  if (!data) return jsonError("Không tìm thấy", 404);
  return NextResponse.json({ item: strip(data) });
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const r = await resolve(ctx);
  if (r instanceof NextResponse) return r;
  const { cfg, id } = r;

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") return jsonError("Dữ liệu không hợp lệ");

  const sb = getSupabaseAdmin();
  const { data: existing, error: getErr } = await sb.from(cfg.table).select("*").eq("id", id).maybeSingle();
  if (getErr) return jsonError(getErr.message, 500);
  if (!existing && !cfg.singleton) return jsonError("Không tìm thấy", 404);

  const { row, errors } = buildRow(cfg, payload, { partial: true, existing });
  if (errors.length) return jsonError(errors.join(". "));
  if (!Object.keys(row).length) return NextResponse.json({ ok: true, item: strip(existing) });

  const q = existing
    ? sb.from(cfg.table).update(row).eq("id", id).select("*").single()
    : sb.from(cfg.table).insert({ ...row, id }).select("*").single();
  const { data, error } = await q;
  if (error) return jsonError(friendlyDbError(error.message), 400);

  const slug = cfg.slugField ? ((data as Record<string, unknown>)[cfg.slugField] as string | null) : null;
  const oldSlug = cfg.slugField && existing ? ((existing as Record<string, unknown>)[cfg.slugField] as string | null) : null;
  revalidateResource(cfg.key, { slug, oldSlug });
  return NextResponse.json({ ok: true, item: strip(data) });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const r = await resolve(ctx);
  if (r instanceof NextResponse) return r;
  const { cfg, id } = r;
  if (cfg.singleton) return jsonError("Không thể xoá cài đặt");

  const sb = getSupabaseAdmin();
  const { data: existing } = await sb.from(cfg.table).select("*").eq("id", id).maybeSingle();
  if (!existing) return jsonError("Không tìm thấy", 404);

  if (cfg.key === "products") {
    const { count } = await sb
      .from("order_items")
      .select("id", { count: "exact", head: true })
      .in("product_sanity_id", [String(id), ...(existing.sanity_id ? [String(existing.sanity_id)] : [])]);
    if (count && count > 0) {
      return jsonError(`Sản phẩm đã có ${count} lượt mua, không xoá được. Hãy tắt "Đang bán" thay vì xoá.`);
    }
  }

  const { error } = await sb.from(cfg.table).delete().eq("id", id);
  if (error) return jsonError(friendlyDbError(error.message), 400);

  if (cfg.key === "products" && existing.master_file_path) {
    await sb.storage.from("private-files").remove([String(existing.master_file_path)]).catch(() => null);
  }
  const slug = cfg.slugField ? ((existing as Record<string, unknown>)[cfg.slugField] as string | null) : null;
  revalidateResource(cfg.key, { slug });
  return NextResponse.json({ ok: true });
}
