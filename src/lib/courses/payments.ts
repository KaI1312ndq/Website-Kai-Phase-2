// Thanh toán khoá học: PayOS (tự xác nhận) hoặc chuyển khoản VietQR (admin xác nhận tay).
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createPaymentLink, getPaymentInfo, isPayOSConfigured } from "@/lib/payos";
import { BANK_CONFIG, generateVietQRUrl } from "@/lib/payment/config";
import { effectivePrice } from "./format";
import { sendEnrollmentEmail, sendPaymentNoticeToKai } from "./email";
import type { Course, Payment } from "./types";

const PAYMENT_COLS =
  "id, kind, ref_id, user_id, email, name, amount, method, status, order_code, payos_payment_link_id, payos_checkout_url, bank_memo, paid_at, expires_at, confirmed_by, created_at";

export function bankMemoFor(orderCode: number): string {
  return `KAI${orderCode}`;
}

function normalizePayment(r: Record<string, unknown>): Payment {
  return { ...(r as unknown as Payment), amount: Number(r.amount) || 0, order_code: Number(r.order_code) };
}

export async function getPaymentByOrderCode(orderCode: number): Promise<Payment | null> {
  const { data, error } = await getSupabaseAdmin().from("payments").select(PAYMENT_COLS).eq("order_code", orderCode).maybeSingle();
  if (error) throw error;
  return data ? normalizePayment(data as Record<string, unknown>) : null;
}

export async function getPaymentById(id: string): Promise<Payment | null> {
  const { data, error } = await getSupabaseAdmin().from("payments").select(PAYMENT_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? normalizePayment(data as Record<string, unknown>) : null;
}

export type BankTransferInfo = {
  qrUrl: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  memo: string;
  amount: number;
};

export function bankInfoFor(p: Pick<Payment, "amount" | "order_code" | "bank_memo">): BankTransferInfo {
  const memo = p.bank_memo || bankMemoFor(p.order_code);
  return {
    qrUrl: generateVietQRUrl({ amount: p.amount, memo }),
    bankName: BANK_CONFIG.bankName,
    accountNumber: BANK_CONFIG.accountNumber,
    accountName: BANK_CONFIG.accountName,
    memo,
    amount: p.amount,
  };
}

export type CheckoutResult =
  | { mode: "payos"; payment: Payment; checkoutUrl: string }
  | { mode: "bank"; payment: Payment };

/**
 * Tạo (hoặc dùng lại) đơn thanh toán khoá học cho user.
 * Có env PayOS -> tạo payment link; không có hoặc PayOS lỗi -> đơn chuyển khoản VietQR.
 */
export async function createCourseCheckout(opts: {
  course: Course;
  userId: string;
  email: string | null;
  name: string | null;
  origin: string;
}): Promise<CheckoutResult> {
  const sb = getSupabaseAdmin();
  const amount = effectivePrice(opts.course);
  const now = new Date();

  // Dùng lại đơn đang chờ còn hạn, cùng số tiền (tránh tạo trùng khi bấm nhiều lần).
  const { data: existing } = await sb
    .from("payments")
    .select(PAYMENT_COLS)
    .eq("kind", "course")
    .eq("ref_id", opts.course.id)
    .eq("user_id", opts.userId)
    .eq("status", "pending")
    .eq("amount", amount)
    .gt("expires_at", now.toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  const reuse = existing && existing[0] ? normalizePayment(existing[0] as Record<string, unknown>) : null;
  if (reuse) {
    if (reuse.method === "payos" && reuse.payos_checkout_url) return { mode: "payos", payment: reuse, checkoutUrl: reuse.payos_checkout_url };
    if (reuse.method === "bank") return { mode: "bank", payment: reuse };
  }

  const usePayOS = isPayOSConfigured();
  const expiresAt = new Date(now.getTime() + (usePayOS ? 24 : 72) * 3600 * 1000);
  const { data: inserted, error } = await sb
    .from("payments")
    .insert({
      kind: "course",
      ref_id: opts.course.id,
      user_id: opts.userId,
      email: opts.email,
      name: opts.name,
      amount,
      method: usePayOS ? "payos" : "bank",
      status: "pending",
      expires_at: expiresAt.toISOString(),
    })
    .select(PAYMENT_COLS)
    .single();
  if (error || !inserted) throw new Error(error?.message || "Không tạo được đơn thanh toán");
  let payment = normalizePayment(inserted as Record<string, unknown>);
  const memo = bankMemoFor(payment.order_code);

  if (usePayOS && amount > 0) {
    try {
      const waitUrl = `${opts.origin}/courses/${opts.course.slug}/thanh-toan/${payment.order_code}`;
      const resp = await createPaymentLink({
        orderCode: payment.order_code,
        amount,
        description: memo,
        cancelUrl: `${waitUrl}?status=cancelled`,
        returnUrl: `${waitUrl}?status=success`,
        expiredAt: Math.floor(expiresAt.getTime() / 1000),
        items: [{ name: opts.course.title.slice(0, 50), quantity: 1, price: amount }],
        buyerName: opts.name || undefined,
        buyerEmail: opts.email || undefined,
      });
      if (resp.code === "00" && resp.data) {
        const { data: upd } = await sb
          .from("payments")
          .update({ bank_memo: memo, payos_payment_link_id: resp.data.paymentLinkId, payos_checkout_url: resp.data.checkoutUrl })
          .eq("id", payment.id)
          .select(PAYMENT_COLS)
          .single();
        if (upd) payment = normalizePayment(upd as Record<string, unknown>);
        return { mode: "payos", payment, checkoutUrl: resp.data.checkoutUrl };
      }
      console.error("[course-checkout] PayOS lỗi, chuyển sang chuyển khoản:", resp.code, resp.desc);
    } catch (e) {
      console.error("[course-checkout] PayOS exception, chuyển sang chuyển khoản:", e);
    }
  }

  // Fallback / mặc định: chuyển khoản VietQR, admin xác nhận tay.
  const bankExpires = new Date(now.getTime() + 72 * 3600 * 1000);
  const { data: upd } = await sb
    .from("payments")
    .update({ method: "bank", bank_memo: memo, expires_at: bankExpires.toISOString() })
    .eq("id", payment.id)
    .select(PAYMENT_COLS)
    .single();
  if (upd) payment = normalizePayment(upd as Record<string, unknown>);
  return { mode: "bank", payment };
}

/** Cấp quyền học (idempotent theo unique(user_id, course_id)). */
export async function grantEnrollment(opts: {
  userId: string;
  courseId: string;
  email?: string | null;
  source: string;
  paymentId?: string | null;
  expiresAt?: string | null;
  note?: string | null;
}): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("enrollments")
    .upsert(
      {
        user_id: opts.userId,
        course_id: opts.courseId,
        email: opts.email ?? null,
        source: opts.source,
        payment_id: opts.paymentId ?? null,
        granted_at: new Date().toISOString(),
        expires_at: opts.expiresAt ?? null,
        note: opts.note ?? null,
      },
      { onConflict: "user_id,course_id" },
    );
  if (error) throw error;
}

/**
 * Đánh dấu đơn đã thanh toán + cấp quyền + gửi email. Idempotent:
 * chỉ lần chuyển pending/expired -> paid đầu tiên mới gửi email; gọi lại chỉ đảm bảo enrollment tồn tại.
 */
export async function markCoursePaymentPaid(
  paymentId: string,
  opts: { confirmedBy: string; raw?: unknown; amountReceived?: number },
): Promise<{ ok: boolean; already?: boolean; error?: string }> {
  const sb = getSupabaseAdmin();
  const current = await getPaymentById(paymentId);
  if (!current) return { ok: false, error: "Không tìm thấy đơn" };
  if (current.kind !== "course" || !current.ref_id) return { ok: false, error: "Đơn không phải khoá học" };
  // Đơn đã huỷ/hết hạn mà tiền vẫn về (PayOS báo hoặc admin xác nhận) -> vẫn ghi nhận là đã thanh toán.
  if (typeof opts.amountReceived === "number" && opts.amountReceived < current.amount) {
    return { ok: false, error: `Số tiền nhận (${opts.amountReceived}) nhỏ hơn số tiền đơn (${current.amount})` };
  }

  let transitioned = false;
  if (current.status !== "paid") {
    const { data: upd } = await sb
      .from("payments")
      .update({ status: "paid", paid_at: new Date().toISOString(), confirmed_by: opts.confirmedBy, raw: (opts.raw ?? null) as never })
      .eq("id", current.id)
      .neq("status", "paid")
      .select("id");
    transitioned = Boolean(upd && upd.length > 0);
  }

  if (!current.user_id) return { ok: false, error: "Đơn thiếu user_id" };
  await grantEnrollment({ userId: current.user_id, courseId: current.ref_id, email: current.email, source: "purchase", paymentId: current.id });

  if (transitioned) {
    const { data: course } = await sb.from("courses").select("title, slug").eq("id", current.ref_id).maybeSingle();
    const title = (course?.title as string) || "Khoá học";
    const slug = (course?.slug as string) || "";
    if (current.email) {
      const r = await sendEnrollmentEmail({ to: current.email, name: current.name, courseTitle: title, courseSlug: slug, amount: current.amount, orderCode: current.order_code });
      if (!r.ok) console.error("[course-payment] Gửi email học viên lỗi:", r.error);
    }
    const k = await sendPaymentNoticeToKai({ courseTitle: title, amount: current.amount, orderCode: current.order_code, email: current.email, method: current.method, confirmedBy: opts.confirmedBy });
    if (!k.ok) console.error("[course-payment] Gửi email báo Kai lỗi:", k.error);
  }
  return { ok: true, already: !transitioned };
}

/** Hỏi PayOS trạng thái đơn (dùng cho trang chờ + cron). Trả về trạng thái sau khi đồng bộ. */
export async function syncPaymentWithPayOS(p: Payment, confirmedBy = "cron"): Promise<Payment["status"]> {
  if (p.status !== "pending" || p.method !== "payos" || !isPayOSConfigured()) return p.status;
  const info = await getPaymentInfo(p.order_code);
  if (info.code !== "00" || !info.data) return p.status;
  const st = info.data.status;
  if (st === "PAID") {
    const r = await markCoursePaymentPaid(p.id, { confirmedBy, raw: info.data, amountReceived: info.data.amountPaid });
    return r.ok ? "paid" : p.status;
  }
  if (st === "CANCELLED" || st === "EXPIRED") {
    const next = st === "CANCELLED" ? "cancelled" : "expired";
    await getSupabaseAdmin().from("payments").update({ status: next }).eq("id", p.id).eq("status", "pending");
    return next;
  }
  return p.status;
}

/** Đơn bank quá hạn -> expired (admin vẫn có thể xác nhận tay nếu tiền về muộn). */
export async function expireStaleBankPayments(): Promise<number> {
  const { data } = await getSupabaseAdmin()
    .from("payments")
    .update({ status: "expired" })
    .eq("status", "pending")
    .eq("method", "bank")
    .lt("expires_at", new Date().toISOString())
    .select("id");
  return data?.length || 0;
}
