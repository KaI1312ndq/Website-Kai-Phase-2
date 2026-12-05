import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, toPublicSupabaseUrl } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * GET /api/shop/download/<downloadToken>/<productId>
 * Kiểm tra đơn đã thanh toán + đã giao + còn hạn + có sản phẩm này, rồi chuyển hướng
 * tới signed URL (5 phút) của file trong bucket private-files.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string; productId: string }> }) {
  const { token, productId } = await params;
  if (!token || token.length > 200 || !isUuid(productId)) {
    return NextResponse.json({ error: "Link không hợp lệ" }, { status: 400 });
  }
  const sb = getSupabaseAdmin();
  const { data: order } = await sb
    .from("orders")
    .select("id, payment_status, delivery_status, download_expires_at")
    .eq("download_token", token)
    .maybeSingle();
  if (!order) return NextResponse.json({ error: "Không tìm thấy đơn" }, { status: 404 });
  if (order.payment_status !== "paid" || order.delivery_status !== "delivered") {
    return NextResponse.json({ error: "Đơn chưa được giao" }, { status: 403 });
  }
  if (order.download_expires_at && new Date(order.download_expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "Link tải đã hết hạn" }, { status: 410 });
  }

  const { data: product } = await sb
    .from("products")
    .select("id, sanity_id, master_file_path, master_file_name")
    .eq("id", productId)
    .maybeSingle();
  if (!product?.master_file_path) return NextResponse.json({ error: "Sản phẩm chưa có file" }, { status: 404 });

  const { data: items } = await sb.from("order_items").select("product_sanity_id").eq("order_id", order.id);
  const owned = (items || []).some((it) => it.product_sanity_id === product.id || (product.sanity_id && it.product_sanity_id === product.sanity_id));
  if (!owned) return NextResponse.json({ error: "Đơn không có sản phẩm này" }, { status: 403 });

  const { data: signed, error } = await sb.storage
    .from("private-files")
    .createSignedUrl(product.master_file_path, 300, { download: product.master_file_name || true });
  if (error || !signed?.signedUrl) {
    return NextResponse.json({ error: "Không tạo được link tải, thử lại sau" }, { status: 500 });
  }
  return NextResponse.redirect(toPublicSupabaseUrl(signed.signedUrl), 302);
}
