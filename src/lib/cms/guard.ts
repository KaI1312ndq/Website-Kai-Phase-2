import "server-only";
import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { isAdmin } from "@/lib/admin";

/**
 * Dùng đầu mỗi API admin:
 *   const guard = await requireAdmin(); if (guard.res) return guard.res;
 */
export async function requireAdmin(): Promise<{ res: NextResponse | null; userId: string | null }> {
  if (!(await isAdmin())) {
    return { res: NextResponse.json({ error: "Không có quyền" }, { status: 401 }), userId: null };
  }
  const user = await currentUser().catch(() => null);
  return { res: null, userId: user?.id || null };
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
