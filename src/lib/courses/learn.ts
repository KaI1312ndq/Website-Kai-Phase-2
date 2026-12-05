// Dữ liệu cho trang học /learn (server-only).
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { getCourseBySlug, getCourseOutline, getProgressMap, flattenLessons } from "./db";
import { canAccessCourse } from "./access";
import type { Course, Lesson, LessonSummary, SectionWithLessons, VideoAsset } from "./types";

export type LearnContext = {
  course: Course;
  outline: SectionWithLessons[];
  lessons: LessonSummary[];
  progress: Map<string, { position_sec: number; completed_at: string | null }>;
  allowed: boolean;
  admin: boolean;
};

/** Khoá + mục lục + tiến độ. Khoá nháp chỉ admin xem được. Trả null nếu không tồn tại. */
export async function getLearnContext(slug: string, userId: string): Promise<LearnContext | null> {
  const course = await getCourseBySlug(slug, true);
  if (!course) return null;
  const access = await canAccessCourse(userId, course.id);
  const admin = access.admin || (course.status !== "published" ? await isAdmin() : false);
  if (course.status !== "published" && !admin) return null;
  const outline = await getCourseOutline(course.id);
  const lessons = flattenLessons(outline);
  const progress = await getProgressMap(userId, lessons.map((l) => l.id));
  return { course, outline, lessons, progress, allowed: access.allowed || admin, admin };
}

export async function getLessonFull(id: string): Promise<Lesson | null> {
  const { data, error } = await getSupabaseAdmin().from("lessons").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? ({ ...(data as Lesson), meta: ((data as Lesson).meta || {}) as Lesson["meta"] }) : null;
}

export async function getVideoAsset(id: string): Promise<VideoAsset | null> {
  const { data, error } = await getSupabaseAdmin().from("course_video_assets").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as VideoAsset) || null;
}

/** Bài nên mở khi vào /learn/[slug]: bài đang xem dở gần nhất, hoặc bài đầu tiên chưa xong. */
export function pickResumeLesson(ctx: LearnContext): LessonSummary | null {
  if (ctx.lessons.length === 0) return null;
  const firstUndone = ctx.lessons.find((l) => !ctx.progress.get(l.id)?.completed_at);
  const inProgress = ctx.lessons.find((l) => {
    const p = ctx.progress.get(l.id);
    return p && !p.completed_at && p.position_sec > 0;
  });
  return inProgress || firstUndone || ctx.lessons[0];
}
