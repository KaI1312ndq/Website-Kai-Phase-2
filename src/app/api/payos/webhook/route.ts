import { NextRequest, NextResponse } from "next/server";
import { handlePayOSWebhook } from "@/lib/payos-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Webhook PayOS dùng chung (khoá học + nạp token video). */
export async function POST(req: NextRequest) {
  return handlePayOSWebhook(req);
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "payos-webhook" });
}
