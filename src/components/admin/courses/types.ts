// Kiểu dữ liệu payload GET /api/admin/courses/[id]
import type { ClassRun, Course, CourseSection, Lesson, VideoStatus } from "@/lib/courses/types";

export type AdminLesson = Lesson;
export type AdminSection = CourseSection & { lessons: AdminLesson[] };
export type AdminAsset = {
  id: string;
  status: VideoStatus;
  duration_sec: number | null;
  renditions: Array<{ name: string; height: number }>;
  original_filename: string | null;
  size_bytes: number | null;
  error: string | null;
  updated_at: string;
};
export type AdminCourseDetail = {
  course: Course;
  sections: AdminSection[];
  assets: AdminAsset[];
  runs: ClassRun[];
};
