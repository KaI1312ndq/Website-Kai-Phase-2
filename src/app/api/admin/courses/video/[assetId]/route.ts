import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { bad, forbidden, requireAdmin, UUID_RE } from "@/lib/courses/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ assetId: string }> };

/** Trạng thái xử lý video (admin poll khi đang processing). */
export async function GET(_req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { assetId } = await ctx.params;
  if (!UUID_RE.test(assetId)) return bad("id không hợp lệ");
  const { data } = await getSupabaseAdmin()
    .from("course_video_assets")
    .select("id, status, duration_sec, renditions, original_filename, size_bytes, error, updated_at")
    .eq("id", assetId)
    .maybeSingle();
  if (!data) return bad("Không tìm thấy video", 404);
  return NextResponse.json({ asset: data });
}

/** Xử lý lại video lỗi: đưa về processing để worker thử lại (file nguồn phải còn trong inbox). */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { assetId } = await ctx.params;
  if (!UUID_RE.test(assetId)) return bad("id không hợp lệ");
  const body = await req.json().catch(() => ({}));
  if (body.action !== "retry") return bad("Hành động không hợp lệ");
  const { data, error } = await getSupabaseAdmin()
    .from("course_video_assets")
    .update({ status: "processing", error: null, processing_started_at: null })
    .eq("id", assetId)
    .eq("status", "failed")
    .not("source_path", "is", null)
    .select("id");
  if (error) return bad(error.message, 500);
  if (!data || data.length === 0) return bad("Chỉ thử lại được video lỗi còn file nguồn. Hãy tải lên lại.", 409);
  return NextResponse.json({ ok: true });
}
