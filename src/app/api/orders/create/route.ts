import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { calculatePrice, generateOrderNumber, generateDownloadToken } from "@/lib/payment/config";
import { getVoucherByCode, getProductsByIds } from "@/lib/queries";
import { normalizeCode, validateVoucher } from "@/lib/voucher";
import { sendDeliveryEmail } from "@/lib/email/send-delivery";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Tạo đơn với các sản phẩm đã chọn. Sản phẩm + voucher + đơn đều nằm trong Postgres.
 * productIds nhận uuid mới hoặc _id Sanity cũ (giỏ hàng lưu từ trước khi chuyển).
 */

const RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = RATE_LIMIT.get(ip);
  if (!entry || entry.resetAt < now) {
    RATE_LIMIT.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: "Quá nhiều đơn trong 1 phút. Vui lòng đợi." }, { status: 429 });
    }

    const body = await req.json();
    const { productIds, customer, voucherCode } = body || {};

    if (!Array.isArray(productIds) || productIds.length === 0 || productIds.length > 10) {
      return NextResponse.json({ error: "productIds phải là mảng 1-10 phần tử" }, { status: 400 });
    }
    if (!customer || typeof customer !== "object") {
      return NextResponse.json({ error: "Thiếu thông tin khách hàng" }, { status: 400 });
    }
    const { name, email, phone } = customer;
    if (!name || typeof name !== "string" || name.trim().length === 0 || name.length > 100) {
      return NextResponse.json({ error: "Tên không hợp lệ" }, { status: 400 });
    }
    if (!email || typeof email !== "string" || !email.includes("@") || email.length > 120) {
      return NextResponse.json({ error: "Email không hợp lệ" }, { status: 400 });
    }
    const phoneClean = typeof phone === "string" ? phone.replace(/\D/g, "") : "";
    if (phoneClean.length < 9 || phoneClean.length > 12) {
      return NextResponse.json({ error: "SĐT không hợp lệ" }, { status: 400 });
    }

    const rows = await getProductsByIds(productIds.map(String), { activeOnly: true });
    // Giữ thứ tự + loại trùng theo id thật
    const products: Array<{ _id: string; title: string; price: number }> = [];
    for (const raw of productIds.map(String)) {
      const r = rows.find((x) => x.id === raw || x.sanity_id === raw);
      if (r && !products.some((p) => p._id === r.id)) products.push({ _id: r.id, title: r.title, price: Number(r.price) });
    }

    const allFound = productIds.every((raw: unknown) => rows.some((x) => x.id === String(raw) || x.sanity_id === String(raw)));
    if (products.length === 0 || !allFound) {
      return NextResponse.json({ error: "Một số sản phẩm không tồn tại hoặc đã hết bán" }, { status: 400 });
    }

    const bundle = calculatePrice(products.length);
    let total = bundle.total;
    let voucherDiscount = 0;
    let appliedCode: string | null = null;

    if (voucherCode && typeof voucherCode === "string" && voucherCode.trim()) {
      const code = normalizeCode(voucherCode);
      const voucher = await getVoucherByCode(code);
      const check = validateVoucher(voucher, total);
      if (!check.ok) {
        return NextResponse.json({ error: `Voucher: ${check.error}` }, { status: 400 });
      }
      voucherDiscount = check.discount;
      total = check.finalTotal;
      appliedCode = check.voucher.code;
    }

    let clerkUserId: string | null = null;
    try {
      const { userId } = await auth();
      clerkUserId = userId || null;
    } catch {}

    const sb = getSupabaseAdmin();

    // Unique order_number (Supabase enforces unique via constraint, retry on collision)
    let orderNumber = generateOrderNumber();
    for (let i = 0; i < 5; i++) {
      const { data: existing } = await sb
        .from("orders")
        .select("id")
        .eq("order_number", orderNumber)
        .maybeSingle();
      if (!existing) break;
      orderNumber = generateOrderNumber();
    }

    const downloadToken = generateDownloadToken();
    const now = new Date();
    const isFree = total === 0;

    // Insert order
    const { data: created, error: orderErr } = await sb
      .from("orders")
      .insert({
        order_number: orderNumber,
        user_id: clerkUserId,
        customer_name: name.trim(),
        customer_email: email.trim().toLowerCase(),
        customer_phone: phoneClean,
        subtotal: bundle.subtotal,
        discount: bundle.discount,
        voucher_code: appliedCode,
        voucher_discount: voucherDiscount,
        total,
        payment_status: isFree ? "paid" : "unpaid",
        delivery_status: "pending",
        download_token: downloadToken,
        status: isFree ? "paid" : "pending",
        paid_at: isFree ? now.toISOString() : null,
      })
      .select("id")
      .single();

    if (orderErr || !created) {
      return NextResponse.json({ error: orderErr?.message || "Tạo đơn thất bại" }, { status: 500 });
    }

    // Insert order_items
    const { error: itemsErr } = await sb.from("order_items").insert(
      products.map((p) => ({
        order_id: created.id,
        product_sanity_id: p._id,
        title_snapshot: p.title,
        price_snapshot: p.price,
        qty: 1,
      })),
    );
    if (itemsErr) {
      // Rollback order nếu items insert fail
      await sb.from("orders").delete().eq("id", created.id);
      return NextResponse.json({ error: itemsErr.message }, { status: 500 });
    }

    // Giữ lượt voucher nguyên tử (consume_voucher kiểm tra còn lượt/còn hạn) + ghi lịch sử
    if (appliedCode) {
      const { data: consumed, error: vErr } = await sb.rpc("consume_voucher", { p_code: appliedCode });
      if (vErr || consumed !== true) {
        await sb.from("orders").delete().eq("id", created.id);
        return NextResponse.json({ error: "Voucher: Mã đã hết lượt sử dụng hoặc hết hạn" }, { status: 400 });
      }
      try {
        await sb.from("voucher_usage").insert({
          voucher_code: appliedCode,
          user_id: clerkUserId,
          order_id: created.id,
          discount_amount: voucherDiscount,
        });
      } catch (e) {
        console.warn("[orders/create] voucher_usage log failed:", e);
      }
    }

    // Free order -> auto-deliver
    if (isFree) {
      try {
        const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const emailResult = await sendDeliveryEmail({
          to: email.trim().toLowerCase(),
          customerName: name.trim(),
          orderNumber,
          total: 0,
          items: products.map((p) => ({ title: p.title })),
          downloadToken,
          expiresAt: expiresAt.toISOString(),
        });
        const patches: Record<string, unknown> = {
          delivery_status: emailResult.ok ? "delivered" : "failed",
          download_expires_at: expiresAt.toISOString(),
        };
        if (emailResult.ok) {
          patches.delivered_at = now.toISOString();
          if (emailResult.emailId) patches.resend_email_id = emailResult.emailId;
        }
        await sb.from("orders").update(patches).eq("id", created.id);
      } catch {
        // Email failure không block order creation
      }
    }

    return NextResponse.json({
      ok: true,
      orderId: created.id,
      orderNumber,
      total,
      isFree,
      redirectUrl: `/shop/order/${orderNumber}`,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
