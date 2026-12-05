import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Health check cho deploy.sh / giám sát trên M1. Không trả thông tin nội bộ.
export function GET() {
  return NextResponse.json({ ok: true });
}
