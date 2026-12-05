// Kiểm tra quyền học / quyền phát video.
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { getActiveEnrollment } from "./db";

export async function canAccessCourse(userId: string | null, courseId: string): Promise<{ allowed: boolean; admin: boolean }> {
  if (!userId) return { allowed: false, admin: false };
  const enr = await getActiveEnrollment(userId, courseId);
  if (enr) return { allowed: true, admin: false };
  const admin = await isAdmin();
  return { allowed: admin, admin };
}

/**
 * Được phát video asset không: bài học dùng asset này là bài xem thử (khoá published),
 * hoặc user có enrollment còn hạn ở khoá chứa bài, hoặc là admin.
 */
export async function canPlayAsset(assetId: string, userId: string | null): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { data: lessons } = await sb.from("lessons").select("id, is_preview, section_id").eq("video_asset_id", assetId);
  const rows = lessons || [];

  if (rows.length > 0) {
    const sectionIds = Array.from(new Set(rows.map((l) => String(l.section_id))));
    const { data: sections } = await sb.from("course_sections").select("id, course_id").in("id", sectionIds);
    const courseBySection = new Map((sections || []).map((s) => [String(s.id), String(s.course_id)]));
    const courseIds = Array.from(new Set(Array.from(courseBySection.values())));

    const previewCourseIds = rows.filter((l) => l.is_preview).map((l) => courseBySection.get(String(l.section_id))).filter(Boolean) as string[];
    if (previewCourseIds.length > 0) {
      const { data: pub } = await sb.from("courses").select("id").in("id", previewCourseIds).eq("status", "published").limit(1);
      if (pub && pub.length > 0) return true;
    }

    if (userId && courseIds.length > 0) {
      const { data: enrs } = await sb.from("enrollments").select("expires_at").eq("user_id", userId).in("course_id", courseIds);
      if ((enrs || []).some((e) => !e.expires_at || new Date(String(e.expires_at)).getTime() > Date.now())) return true;
    }
  }

  if (!userId) return false;
  return isAdmin();
}
