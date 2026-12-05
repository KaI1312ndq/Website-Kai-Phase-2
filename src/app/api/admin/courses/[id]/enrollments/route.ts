import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, findUserIdByEmail, forbidden, requireAdmin, UUID_RE } from "@/lib/courses/admin";
import { grantEnrollment } from "@/lib/courses/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Danh sách học viên của khoá. */
export async function GET(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const { data, error } = await getSupabaseAdmin()
    .from("enrollments")
    .select("id, user_id, email, source, payment_id, granted_at, expires_at, note")
    .eq("course_id", id)
    .order("granted_at", { ascending: false })
    .limit(1000);
  if (error) return bad(error.message, 500);
  return NextResponse.json({ enrollments: data || [] });
}

/** Cấp quyền học thủ công. Body: { email, expires_at?: "YYYY-MM-DD", note? } */
export async function POST(req: NextRequest, ctx: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("Email không hợp lệ");
  const exp = String(body.expires_at || "").trim();
  if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) return bad("Ngày hết hạn dạng YYYY-MM-DD");

  const userId = await findUserIdByEmail(email);
  if (!userId) return bad("Email này chưa có tài khoản trên website. Nhờ học viên đăng ký tài khoản trước rồi cấp lại.", 404);

  try {
    await grantEnrollment({
      userId,
      courseId: id,
      email,
      source: "admin",
      expiresAt: exp ? new Date(`${exp}T23:59:59+07:00`).toISOString() : null,
      note: String(body.note || "").trim() || `Cấp bởi ${admin}`,
    });
  } catch (e) {
    return bad(e instanceof Error ? e.message : "Không cấp được quyền", 500);
  }
  return NextResponse.json({ ok: true });
}

/** Thu hồi quyền học. Query: ?enrollmentId= */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const enrollmentId = req.nextUrl.searchParams.get("enrollmentId") || "";
  if (!UUID_RE.test(id) || !UUID_RE.test(enrollmentId)) return bad("id không hợp lệ");
  const { error } = await getSupabaseAdmin().from("enrollments").delete().eq("id", enrollmentId).eq("course_id", id);
  if (error) return bad(error.message, 500);
  return NextResponse.json({ ok: true });
}
