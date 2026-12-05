import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";
import { runFields } from "@/lib/courses/run-fields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tạo lớp offline (class run). Body: name, start_date, schedule_text, sessions, location, capacity_min/max, price, sale_price, price_note, status */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = runFields(body, true);
  if ("error" in parsed) return bad(parsed.error);
  const sb = getSupabaseAdmin();
  const { data: last } = await sb.from("class_runs").select("sort").eq("course_id", id).order("sort", { ascending: false }).limit(1);
  const { data, error } = await sb
    .from("class_runs")
    .insert({ ...parsed.fields, course_id: id, sort: (Number(last?.[0]?.sort) || 0) + 10 })
    .select("*")
    .single();
  if (error || !data) return bad(error?.message.includes("duplicate") ? "Tên lớp đã tồn tại trong khoá" : error?.message || "Không tạo được lớp", 500);
  await revalidateByCourseId(id);
  return NextResponse.json({ run: data });
}
