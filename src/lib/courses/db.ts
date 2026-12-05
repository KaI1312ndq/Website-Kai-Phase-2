// Truy vấn khoá học phía server (service role qua getSupabaseAdmin). Không import vào client component.
import "server-only";
import { cache } from "react";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  ClassRun,
  Course,
  CourseSection,
  Enrollment,
  LessonSummary,
  SectionWithLessons,
} from "./types";

const COURSE_COLS =
  "id, slug, kind, title, subtitle, cover_url, description_json, description_html, highlights, faq, price, sale_price, status, seo_title, seo_description, sort, meta, created_at, updated_at";
const LESSON_SUMMARY_COLS = "id, section_id, slug, title, type, duration_sec, is_preview, meta, sort, video_asset_id";

function normalizeCourse(row: Record<string, unknown>): Course {
  return {
    ...(row as unknown as Course),
    highlights: Array.isArray(row.highlights) ? (row.highlights as string[]) : [],
    faq: Array.isArray(row.faq) ? (row.faq as Course["faq"]) : [],
    meta: (row.meta && typeof row.meta === "object" ? row.meta : {}) as Course["meta"],
    price: Number(row.price) || 0,
    sale_price: row.sale_price === null || row.sale_price === undefined ? null : Number(row.sale_price),
  };
}

/** Chạy truy vấn, lỗi (thiếu env lúc build, DB tạm chết) -> trả fallback thay vì làm hỏng trang. */
export async function safeQuery<T>(fn: () => Promise<T>, fallback: T, label = "courses"): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[${label}]`, e instanceof Error ? e.message : e);
    return fallback;
  }
}

export const listPublishedCourses = cache(async (): Promise<Course[]> => {
  const { data, error } = await getSupabaseAdmin()
    .from("courses")
    .select(COURSE_COLS)
    .eq("status", "published")
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data || []).map((r) => normalizeCourse(r as Record<string, unknown>));
});

export const getCourseBySlug = cache(async (slug: string, includeDraft = false): Promise<Course | null> => {
  let q = getSupabaseAdmin().from("courses").select(COURSE_COLS).eq("slug", slug);
  if (!includeDraft) q = q.eq("status", "published");
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data ? normalizeCourse(data as Record<string, unknown>) : null;
});

export const getCourseById = cache(async (id: string): Promise<Course | null> => {
  const { data, error } = await getSupabaseAdmin().from("courses").select(COURSE_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? normalizeCourse(data as Record<string, unknown>) : null;
});

export const getCourseOutline = cache(async (courseId: string): Promise<SectionWithLessons[]> => {
  const sb = getSupabaseAdmin();
  const { data: sections, error } = await sb
    .from("course_sections")
    .select("id, course_id, title, meta, sort")
    .eq("course_id", courseId)
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  const secs = (sections || []) as CourseSection[];
  if (secs.length === 0) return [];
  const { data: lessons, error: lErr } = await sb
    .from("lessons")
    .select(LESSON_SUMMARY_COLS)
    .in("section_id", secs.map((s) => s.id))
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  if (lErr) throw lErr;
  const bySection = new Map<string, LessonSummary[]>();
  for (const l of (lessons || []) as LessonSummary[]) {
    const arr = bySection.get(l.section_id) || [];
    arr.push({ ...l, meta: (l.meta || {}) as LessonSummary["meta"] });
    bySection.set(l.section_id, arr);
  }
  return secs.map((s) => ({ ...s, meta: (s.meta || {}) as CourseSection["meta"], lessons: bySection.get(s.id) || [] }));
});

/** Các lớp offline còn hiển thị (open/full), sắp theo sort. */
export const getActiveClassRuns = cache(async (courseId: string): Promise<ClassRun[]> => {
  const { data, error } = await getSupabaseAdmin()
    .from("class_runs")
    .select("*")
    .eq("course_id", courseId)
    .in("status", ["open", "full"])
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data || []) as ClassRun[]).map((r) => ({ ...r, price: Number(r.price) || 0, sale_price: r.sale_price === null ? null : Number(r.sale_price) }));
});

/** Lấy lớp open/full cho nhiều khoá một lần (trang /courses). */
export async function getActiveClassRunsFor(courseIds: string[]): Promise<Map<string, ClassRun[]>> {
  const map = new Map<string, ClassRun[]>();
  if (courseIds.length === 0) return map;
  const { data, error } = await getSupabaseAdmin()
    .from("class_runs")
    .select("*")
    .in("course_id", courseIds)
    .in("status", ["open", "full"])
    .order("sort", { ascending: true });
  if (error) throw error;
  for (const r of (data || []) as ClassRun[]) {
    const arr = map.get(r.course_id) || [];
    arr.push({ ...r, price: Number(r.price) || 0, sale_price: r.sale_price === null ? null : Number(r.sale_price) });
    map.set(r.course_id, arr);
  }
  return map;
}

export function isEnrollmentActive(e: Pick<Enrollment, "expires_at"> | null | undefined): boolean {
  if (!e) return false;
  return !e.expires_at || new Date(e.expires_at).getTime() > Date.now();
}

export async function getActiveEnrollment(userId: string, courseId: string): Promise<Enrollment | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("enrollments")
    .select("*")
    .eq("user_id", userId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (error) throw error;
  const e = data as Enrollment | null;
  return isEnrollmentActive(e) ? e : null;
}

export async function listUserEnrollments(userId: string): Promise<Array<Enrollment & { course: Course | null }>> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("enrollments").select("*").eq("user_id", userId).order("granted_at", { ascending: false });
  if (error) throw error;
  const rows = (data || []) as Enrollment[];
  if (rows.length === 0) return [];
  const { data: courses } = await sb.from("courses").select(COURSE_COLS).in("id", rows.map((r) => r.course_id));
  const byId = new Map((courses || []).map((c) => [String((c as { id: string }).id), normalizeCourse(c as Record<string, unknown>)]));
  return rows.map((r) => ({ ...r, course: byId.get(r.course_id) || null }));
}

export async function getProgressMap(userId: string, lessonIds: string[]): Promise<Map<string, { position_sec: number; completed_at: string | null }>> {
  const map = new Map<string, { position_sec: number; completed_at: string | null }>();
  if (lessonIds.length === 0) return map;
  const { data, error } = await getSupabaseAdmin()
    .from("lesson_progress")
    .select("lesson_id, position_sec, completed_at")
    .eq("user_id", userId)
    .in("lesson_id", lessonIds);
  if (error) throw error;
  for (const r of data || []) map.set(String(r.lesson_id), { position_sec: Number(r.position_sec) || 0, completed_at: (r.completed_at as string) || null });
  return map;
}

export function flattenLessons<L>(outline: SectionWithLessons<L>[]): L[] {
  return outline.flatMap((s) => s.lessons);
}

export function totalDuration(outline: SectionWithLessons[]): number {
  return flattenLessons(outline).reduce((sum, l) => sum + (Number(l.duration_sec) || 0), 0);
}
