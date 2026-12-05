import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { bankInfoFor, getPaymentByOrderCode, syncPaymentWithPayOS } from "@/lib/courses/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Trạng thái đơn khoá học cho trang chờ (chỉ chủ đơn hoặc admin). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ orderCode: string }> }) {
  const { orderCode } = await ctx.params;
  const code = Number(orderCode);
  if (!Number.isSafeInteger(code) || code <= 0) return NextResponse.json({ error: "Mã đơn không hợp lệ" }, { status: 400 });

  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Cần đăng nhập" }, { status: 401 });

  const payment = await getPaymentByOrderCode(code);
  if (!payment || payment.kind !== "course") return NextResponse.json({ error: "Không tìm thấy đơn" }, { status: 404 });
  if (payment.user_id !== userId && !(await isAdmin())) return NextResponse.json({ error: "Không tìm thấy đơn" }, { status: 404 });

  let status = payment.status;
  if (status === "pending" && payment.method === "payos") {
    try {
      status = await syncPaymentWithPayOS(payment, "poll");
    } catch (e) {
      console.error("[payment-status] PayOS sync lỗi:", e);
    }
  }

  const { data: course } = await getSupabaseAdmin().from("courses").select("slug, title").eq("id", payment.ref_id).maybeSingle();

  return NextResponse.json(
    {
      orderCode: payment.order_code,
      status,
      method: payment.method,
      amount: payment.amount,
      expiresAt: payment.expires_at,
      checkoutUrl: payment.payos_checkout_url,
      bank: payment.method === "bank" ? bankInfoFor(payment) : null,
      course: course ? { slug: course.slug, title: course.title } : null,
      learnUrl: course ? `/learn/${course.slug}` : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
