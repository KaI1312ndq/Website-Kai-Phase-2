import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, jsonError } from "@/lib/cms/guard";
import { getResource } from "@/lib/cms/resources";
import { buildRow, friendlyDbError } from "@/lib/cms/server";
import { revalidateResource } from "@/lib/cms/revalidate";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET  /api/admin/content/<resource>?q=&page=1&pageSize=50&<filter>=<value>
 * POST /api/admin/content/<resource>   body = dữ liệu form -> tạo mới
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const cfg = getResource((await params).resource);
  if (!cfg) return jsonError("Không có loại nội dung này", 404);

  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(500, Math.max(1, Number(sp.get("pageSize")) || 50));
  const q = (sp.get("q") || "").replace(/[,()%*\\]/g, " ").trim().slice(0, 100);

  const sb = getSupabaseAdmin();
  let query = sb.from(cfg.table).select(cfg.listSelect, { count: "exact" });

  if (q && cfg.searchFields.length) {
    query = query.or(cfg.searchFields.map((f) => `${f}.ilike.*${q}*`).join(","));
  }
  for (const f of cfg.filters || []) {
    const v = sp.get(f.key);
    if (!v || !f.options.some((o) => o.value === v)) continue;
    query = v === "true" || v === "false" ? query.eq(f.key, v === "true") : query.eq(f.key, v);
  }
  if (cfg.key === "product-testimonials" && sp.get("product_id")) {
    query = query.eq("product_id", sp.get("product_id")!);
  }
  for (const o of cfg.orderBy) {
    query = query.order(o.column, { ascending: o.ascending, nullsFirst: o.nullsFirst ?? false });
  }
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) return jsonError(error.message, 500);
  return NextResponse.json({ items: data || [], total: count || 0, page, pageSize });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;
  const cfg = getResource((await params).resource);
  if (!cfg) return jsonError("Không có loại nội dung này", 404);
  if (cfg.singleton) return jsonError("Loại nội dung này chỉ có 1 bản ghi, dùng PATCH");

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") return jsonError("Dữ liệu không hợp lệ");

  const { row, errors } = buildRow(cfg, { ...(cfg.defaults || {}), ...payload }, { partial: false });
  if (errors.length) return jsonError(errors.join(". "));

  const { data, error } = await getSupabaseAdmin().from(cfg.table).insert(row).select("*").single();
  if (error) return jsonError(friendlyDbError(error.message), 400);

  revalidateResource(cfg.key, { slug: cfg.slugField ? (data as Record<string, string>)[cfg.slugField] : null });
  return NextResponse.json({ ok: true, item: data });
}
