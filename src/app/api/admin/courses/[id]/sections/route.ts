import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateByCourseId, UUID_RE } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Thêm chương. Body: { title } */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  if (!title) return bad("Nhập tên chương");
  const sb = getSupabaseAdmin();
  const { data: last } = await sb.from("course_sections").select("sort").eq("course_id", id).order("sort", { ascending: false }).limit(1);
  const { data, error } = await sb
    .from("course_sections")
    .insert({ course_id: id, title, sort: (Number(last?.[0]?.sort) || 0) + 10 })
    .select("*")
    .single();
  if (error || !data) return bad(error?.message || "Không tạo được chương", 500);
  await revalidateByCourseId(id);
  return NextResponse.json({ section: { ...data, lessons: [] } });
}
