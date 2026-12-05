import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, UUID_RE } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["pending", "contacted", "approved", "enrolled", "rejected"];

/** Cập nhật đơn đăng ký lớp offline. Body: { status?, class_run_id?, admin_note? } */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ appId: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();
  const { appId } = await ctx.params;
  if (!UUID_RE.test(appId)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const sb = getSupabaseAdmin();
  const { data: cur } = await sb.from("course_applications").select("id, meta").eq("id", appId).maybeSingle();
  if (!cur) return bad("Không tìm thấy đơn", 404);

  const upd: Record<string, unknown> = {};
  if ("status" in body) {
    if (!STATUSES.includes(String(body.status))) return bad("Trạng thái không hợp lệ");
    upd.status = body.status;
  }
  if ("class_run_id" in body) {
    const r = body.class_run_id ? String(body.class_run_id) : null;
    if (r && !UUID_RE.test(r)) return bad("Lớp không hợp lệ");
    upd.class_run_id = r;
  }
  if ("admin_note" in body) {
    upd.meta = { ...((cur.meta as Record<string, unknown>) || {}), admin_note: String(body.admin_note || "").slice(0, 2000), admin_updated_by: admin, admin_updated_at: new Date().toISOString() };
  }
  if (Object.keys(upd).length === 0) return bad("Không có gì để cập nhật");
  const { error } = await sb.from("course_applications").update(upd).eq("id", appId);
  if (error) return bad(error.message, 500);
  return NextResponse.json({ ok: true });
}
