import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getPaymentInfo, isPayOSConfigured } from "@/lib/payos";
import { expireStaleBankPayments, syncPaymentWithPayOS } from "@/lib/courses/payments";
import type { Payment } from "@/lib/courses/types";

export const runtime = "nodejs";

/**
 * Vercel Cron: every 1 minute.
 * Safety net for PayOS webhook failures.
 *
 * Scans pending video_payments + payments (khoá học) older than 30s, queries PayOS API per row,
 * credits tokens if PayOS reports PAID, marks expired/cancelled accordingly.
 *
 * Idempotent: credit_tokens_from_payment guards against double-credit.
 *
 * Auth: Vercel cron sets `Authorization: Bearer <CRON_SECRET>` header
 * automatically if CRON_SECRET env is set. We also accept the `x-vercel-cron`
 * header which Vercel adds on its cron invocations.
 */
export async function GET(req: NextRequest) {
  // Chỉ tin header x-vercel-cron khi đang chạy trên Vercel; tự host (M1) bắt buộc Bearer CRON_SECRET.
  const isVercelCron = process.env.VERCEL === "1" && req.headers.get("x-vercel-cron") === "1";
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (!isVercelCron && (!cronSecret || bearer !== cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  const cutoff = new Date(Date.now() - 30_000).toISOString();

  // ── Đơn khoá học (bảng payments) ──
  const course: { expiredBank: number; checked: number; results: Array<{ order_code: number; status: string; detail?: string }> } = {
    expiredBank: 0,
    checked: 0,
    results: [],
  };
  try {
    course.expiredBank = await expireStaleBankPayments();
    if (isPayOSConfigured()) {
      const { data: pendingCourse } = await sb
        .from("payments")
        .select("id, kind, ref_id, user_id, email, name, amount, method, status, order_code, payos_payment_link_id, payos_checkout_url, bank_memo, paid_at, expires_at, confirmed_by, created_at")
        .eq("status", "pending")
        .eq("method", "payos")
        .lt("created_at", cutoff)
        .limit(50);
      for (const row of (pendingCourse || []) as Payment[]) {
        course.checked++;
        try {
          const p = { ...row, amount: Number(row.amount), order_code: Number(row.order_code) };
          if (p.expires_at && new Date(p.expires_at) < new Date()) {
            // Hỏi PayOS lần cuối trước khi đóng (tiền có thể về sát giờ).
            const st = await syncPaymentWithPayOS(p, "cron");
            if (st === "pending") await sb.from("payments").update({ status: "expired" }).eq("id", p.id).eq("status", "pending");
            course.results.push({ order_code: p.order_code, status: st === "pending" ? "expired" : st });
            continue;
          }
          const st = await syncPaymentWithPayOS(p, "cron");
          course.results.push({ order_code: p.order_code, status: st });
        } catch (e) {
          course.results.push({ order_code: Number(row.order_code), status: "error", detail: String(e) });
        }
      }
    }
  } catch (e) {
    course.results.push({ order_code: 0, status: "error", detail: String(e) });
  }

  const { data: pending, error } = await sb
    .from("video_payments")
    .select("id, payos_order_code, amount_vnd, expires_at, created_at")
    .eq("status", "pending")
    .eq("method", "bank")
    .lt("created_at", cutoff)
    .not("payos_order_code", "is", null)
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message, course }, { status: 500 });
  }

  if (!pending || pending.length === 0 || !isPayOSConfigured()) {
    return NextResponse.json({ ok: true, checked: 0, course });
  }

  const results: Array<{ id: string; action: string; detail?: string }> = [];

  for (const row of pending) {
    // Expired check (24h)
    if (new Date(row.expires_at) < new Date()) {
      await sb.from("video_payments").update({ status: "expired" }).eq("id", row.id);
      results.push({ id: row.id, action: "expired" });
      continue;
    }

    try {
      const info = await getPaymentInfo(Number(row.payos_order_code));
      if (info.code !== "00") {
        results.push({ id: row.id, action: "skip", detail: `PayOS ${info.code}` });
        continue;
      }
      const status = info.data?.status;
      if (status === "PAID") {
        const { error: creditErr } = await sb.rpc("credit_tokens_from_payment", { p_payment_id: row.id });
        if (creditErr) {
          results.push({ id: row.id, action: "credit_failed", detail: creditErr.message });
        } else {
          results.push({ id: row.id, action: "credited" });
        }
      } else if (status === "CANCELLED" || status === "EXPIRED") {
        await sb.from("video_payments").update({ status: status.toLowerCase() }).eq("id", row.id);
        results.push({ id: row.id, action: status.toLowerCase() });
      } else {
        results.push({ id: row.id, action: "still_pending" });
      }
    } catch (e) {
      results.push({ id: row.id, action: "error", detail: String(e) });
    }
  }

  return NextResponse.json({ ok: true, checked: pending.length, results, course });
}
