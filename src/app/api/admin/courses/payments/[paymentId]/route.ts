import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, UUID_RE } from "@/lib/courses/admin";
import { getPaymentById, markCoursePaymentPaid } from "@/lib/courses/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin xử lý đơn. Body: { action: "confirm" | "cancel" }
 * confirm: đã nhận chuyển khoản -> paid + cấp quyền + email (idempotent).
 * cancel: huỷ đơn đang chờ.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ paymentId: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();
  const { paymentId } = await ctx.params;
  if (!UUID_RE.test(paymentId)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const p = await getPaymentById(paymentId);
  if (!p || p.kind !== "course") return bad("Không tìm thấy đơn", 404);

  if (body.action === "confirm") {
    const r = await markCoursePaymentPaid(p.id, { confirmedBy: `admin:${admin}` });
    if (!r.ok) return bad(r.error || "Không xác nhận được", 500);
    return NextResponse.json({ ok: true, already: r.already });
  }
  if (body.action === "cancel") {
    if (p.status === "paid") return bad("Đơn đã thanh toán, không huỷ được. Thu hồi quyền học ở tab Học viên nếu cần.");
    const { error } = await getSupabaseAdmin().from("payments").update({ status: "cancelled", confirmed_by: `admin:${admin}` }).eq("id", p.id).neq("status", "paid");
    if (error) return bad(error.message, 500);
    return NextResponse.json({ ok: true });
  }
  return bad("Hành động không hợp lệ");
}
