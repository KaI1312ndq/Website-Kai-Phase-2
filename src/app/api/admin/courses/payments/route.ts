import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Danh sách thanh toán khoá học. Query: status=pending|paid|cancelled|expired|all, q= (email / mã đơn) */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();
  const status = req.nextUrl.searchParams.get("status") || "all";
  const q = (req.nextUrl.searchParams.get("q") || "").trim().replace(/[%,()]/g, "");
  const sb = getSupabaseAdmin();
  let qb = sb
    .from("payments")
    .select("id, kind, ref_id, user_id, email, name, amount, method, status, order_code, bank_memo, paid_at, expires_at, confirmed_by, created_at")
    .eq("kind", "course")
    .order("created_at", { ascending: false })
    .limit(300);
  if (["pending", "paid", "cancelled", "expired"].includes(status)) qb = qb.eq("status", status);
  if (q) qb = /^\d+$/.test(q) ? qb.eq("order_code", Number(q)) : qb.or(`email.ilike.%${q}%,name.ilike.%${q}%,bank_memo.ilike.%${q}%`);
  const { data, error } = await qb;
  if (error) return bad(error.message, 500);
  const ids = Array.from(new Set((data || []).map((p) => p.ref_id).filter(Boolean) as string[]));
  const { data: courses } = ids.length ? await sb.from("courses").select("id, title, slug").in("id", ids) : { data: [] as Array<{ id: string; title: string; slug: string }> };
  const byId = new Map((courses || []).map((c) => [String(c.id), { title: String(c.title), slug: String(c.slug) }]));
  return NextResponse.json({ payments: (data || []).map((p) => ({ ...p, course: p.ref_id ? byId.get(String(p.ref_id)) || null : null })) });
}
