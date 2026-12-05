import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";
import { runFields } from "@/lib/courses/run-fields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ runId: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { runId } = await ctx.params;
  if (!UUID_RE.test(runId)) return bad("id không hợp lệ");
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = runFields(body, false);
  if ("error" in parsed) return bad(parsed.error);
  if (Object.keys(parsed.fields).length === 0) return bad("Không có gì để cập nhật");
  const { data, error } = await getSupabaseAdmin().from("class_runs").update(parsed.fields).eq("id", runId).select("*").single();
  if (error || !data) return bad(error?.message.includes("duplicate") ? "Tên lớp đã tồn tại trong khoá" : error?.message || "Không lưu được", 500);
  await revalidateByCourseId(String(data.course_id));
  return NextResponse.json({ run: data });
}

/** Xoá lớp: đơn đăng ký đã gắn lớp vẫn giữ (class_run_id -> null). */
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { runId } = await ctx.params;
  if (!UUID_RE.test(runId)) return bad("id không hợp lệ");
  const sb = getSupabaseAdmin();
  const { data: run } = await sb.from("class_runs").select("course_id").eq("id", runId).maybeSingle();
  if (!run) return bad("Không tìm thấy lớp", 404);
  const { count } = await sb.from("course_applications").select("id", { count: "exact", head: true }).eq("class_run_id", runId);
  if ((count || 0) > 0) return bad(`Lớp đã có ${count} đơn đăng ký. Đổi trạng thái sang Đã đóng thay vì xoá.`);
  const { error } = await sb.from("class_runs").delete().eq("id", runId);
  if (error) return bad(error.message, 500);
  await revalidateByCourseId(String(run.course_id));
  return NextResponse.json({ ok: true });
}
