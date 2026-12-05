// Xử lý webhook PayOS dùng chung cho mọi loại đơn:
//  - bảng payments (khoá học, ...)  -> cấp enrollment + email
//  - bảng video_payments (nạp token) -> credit_tokens_from_payment như cũ
// Cả /api/payos/webhook và /api/video/payos-webhook đều gọi hàm này, nên cấu hình URL nào trên PayOS cũng chạy.
import "server-only";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { verifyWebhookSignature, type PayOSWebhookBody } from "@/lib/payos";
import { markCoursePaymentPaid } from "@/lib/courses/payments";

export async function handlePayOSWebhook(req: Request): Promise<NextResponse> {
  let body: PayOSWebhookBody;
  try {
    body = (await req.json()) as PayOSWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  let ok = false;
  try {
    ok = verifyWebhookSignature(body);
  } catch (e) {
    return NextResponse.json({ error: "Signature verify failed", detail: String(e) }, { status: 401 });
  }
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  // Ping kiểm tra URL của PayOS hoặc giao dịch không thành công
  if (!body.success) return NextResponse.json({ ok: true, ignored: "not success" });

  const orderCode = body.data?.orderCode;
  if (!orderCode) return NextResponse.json({ error: "Missing orderCode" }, { status: 400 });

  const sb = getSupabaseAdmin();

  // 1) Đơn chung (khoá học)
  const { data: pay } = await sb.from("payments").select("id, amount, status").eq("order_code", orderCode).maybeSingle();
  if (pay) {
    const r = await markCoursePaymentPaid(String(pay.id), {
      confirmedBy: "payos",
      raw: body.data,
      amountReceived: Number(body.data.amount),
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, kind: "course", already: r.already });
  }

  // 2) Nạp token video (logic cũ giữ nguyên)
  const { data: payment, error } = await sb
    .from("video_payments")
    .select("id, user_id, amount_vnd, status")
    .eq("payos_order_code", orderCode)
    .maybeSingle();

  if (error || !payment) {
    // Có thể là ping xác minh của PayOS cho đơn không tồn tại: vẫn ack.
    return NextResponse.json({ ok: true, note: "payment not found, ack" });
  }
  if (payment.status === "completed") return NextResponse.json({ ok: true, note: "already completed" });

  if (Number(body.data.amount) !== Number(payment.amount_vnd)) {
    await sb.from("video_payments").update({ status: "failed" }).eq("id", payment.id);
    return NextResponse.json(
      { ok: false, error: "Amount mismatch", expected: payment.amount_vnd, received: body.data.amount },
      { status: 400 },
    );
  }

  const { error: rpcErr } = await sb.rpc("credit_tokens_from_payment", { p_payment_id: payment.id });
  if (rpcErr) return NextResponse.json({ error: "Credit failed", detail: rpcErr.message }, { status: 500 });

  await sb.from("video_payments").update({ casso_tx_id: body.data.reference }).eq("id", payment.id);
  return NextResponse.json({ ok: true, kind: "video" });
}
