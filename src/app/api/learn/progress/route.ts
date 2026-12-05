import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { canAccessCourse } from "@/lib/courses/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lưu tiến độ bài học. Body: { lessonId, positionSec?, completed?: boolean }
 * completed=true -> đặt completed_at (giữ mốc cũ nếu đã có); completed=false -> bỏ đánh dấu.
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Cần đăng nhập" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) return NextResponse.json({ error: "lessonId không hợp lệ" }, { status: 400 });
  const positionSec = Math.max(0, Math.min(24 * 3600, Math.floor(Number(body.positionSec) || 0)));

  const sb = getSupabaseAdmin();
  const { data: lesson } = await sb.from("lessons").select("id, section_id").eq("id", lessonId).maybeSingle();
  if (!lesson) return NextResponse.json({ error: "Không tìm thấy bài học" }, { status: 404 });
  const { data: section } = await sb.from("course_sections").select("course_id").eq("id", lesson.section_id).maybeSingle();
  if (!section) return NextResponse.json({ error: "Không tìm thấy khoá học" }, { status: 404 });

  const access = await canAccessCourse(userId, String(section.course_id));
  if (!access.allowed) return NextResponse.json({ error: "Chưa có quyền học" }, { status: 403 });

  const { data: existing } = await sb
    .from("lesson_progress")
    .select("completed_at, position_sec")
    .eq("user_id", userId)
    .eq("lesson_id", lessonId)
    .maybeSingle();

  let completedAt: string | null = (existing?.completed_at as string) || null;
  if (body.completed === true && !completedAt) completedAt = new Date().toISOString();
  if (body.completed === false) completedAt = null;

  const { error } = await sb.from("lesson_progress").upsert(
    {
      user_id: userId,
      lesson_id: lessonId,
      position_sec: body.positionSec === undefined ? Number(existing?.position_sec) || 0 : positionSec,
      completed_at: completedAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,lesson_id" },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, completed: Boolean(completedAt) });
}
