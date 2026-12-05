import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, revalidateCoursePages } from "@/lib/courses/admin";
import { slugify } from "@/lib/courses/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Danh sách mọi khoá (kể cả nháp) + số học viên. */
export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("courses")
    .select("id, slug, kind, title, subtitle, price, sale_price, status, sort, meta, updated_at")
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return bad(error.message, 500);
  const { data: enrs } = await sb.from("enrollments").select("course_id");
  const counts = new Map<string, number>();
  for (const e of enrs || []) counts.set(String(e.course_id), (counts.get(String(e.course_id)) || 0) + 1);
  return NextResponse.json({ courses: (data || []).map((c) => ({ ...c, students: counts.get(String(c.id)) || 0 })) });
}

/** Tạo khoá mới (mặc định nháp). Body: { title, kind, slug? } */
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return forbidden();
  const body = await req.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  if (title.length < 3) return bad("Tên khoá cần ít nhất 3 ký tự");
  const kind = body.kind === "offline" ? "offline" : "online";
  const slug = slugify(String(body.slug || title));
  if (!slug) return bad("Slug không hợp lệ");

  const sb = getSupabaseAdmin();
  const { data: dup } = await sb.from("courses").select("id").eq("slug", slug).maybeSingle();
  if (dup) return bad(`Slug "${slug}" đã tồn tại, chọn slug khác`, 409);

  const { data: maxSort } = await sb.from("courses").select("sort").order("sort", { ascending: false }).limit(1);
  const sort = (Number(maxSort?.[0]?.sort) || 0) + 10;
  const { data, error } = await sb
    .from("courses")
    .insert({ title, slug, kind, status: "draft", sort })
    .select("id, slug")
    .single();
  if (error || !data) return bad(error?.message || "Không tạo được khoá", 500);
  revalidateCoursePages(null);
  return NextResponse.json({ id: data.id, slug: data.slug });
}
