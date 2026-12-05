import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { slugify } from "./format";

/** Slug bài học không trùng trong cả khoá (URL /learn/[course]/[lesson] tìm theo slug trong khoá). */
export async function uniqueLessonSlug(courseId: string, input: string, excludeLessonId?: string): Promise<string> {
  const base = slugify(input) || "bai-hoc";
  const sb = getSupabaseAdmin();
  const { data: sections } = await sb.from("course_sections").select("id").eq("course_id", courseId);
  const ids = (sections || []).map((s) => String(s.id));
  if (ids.length === 0) return base;
  const { data } = await sb.from("lessons").select("id, slug").in("section_id", ids).like("slug", `${base}%`);
  const taken = new Set((data || []).filter((l) => String(l.id) !== excludeLessonId).map((l) => String(l.slug)));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 500; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now()}`;
}
