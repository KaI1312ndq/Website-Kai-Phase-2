import { NextRequest, NextResponse } from "next/server";
import { handlePayOSWebhook } from "@/lib/payos-webhook";

export const runtime = "nodejs";

/**
 * PayOS webhook (URL cũ, giữ để không phải đổi cấu hình PayOS).
 * Dùng chung handler với /api/payos/webhook: xử lý cả nạp token video lẫn đơn khoá học.
 *
 * Setup: my.payos.vn -> Channels -> [kênh] -> Webhook:
 *   https://www.nguyenducquang.website/api/payos/webhook  (khuyên dùng)
 *   hoặc https://www.nguyenducquang.website/api/video/payos-webhook
 */
export async function POST(req: NextRequest) {
  return handlePayOSWebhook(req);
}

/** PayOS dùng POST. GET trả 200 để dễ kiểm tra. */
export async function GET() {
  return NextResponse.json({ ok: true, service: "payos-webhook" });
}
