// Kiểu dữ liệu hệ thống khoá học (khớp migration 0010_courses.sql).

export type CourseKind = "online" | "offline";
export type CourseStatus = "draft" | "published";
export type LessonType = "video" | "text" | "file";
export type VideoStatus = "uploading" | "processing" | "ready" | "failed";
export type PaymentStatus = "pending" | "paid" | "cancelled" | "expired";
export type PaymentMethod = "payos" | "bank";
export type ClassRunStatus = "open" | "full" | "closed" | "done";

export type FaqItem = { q: string; a: string };

export type CourseMeta = {
  duration_text?: string;
  audience?: string;
  level?: string;
  landing_path?: string;
  accent?: string;
  [k: string]: unknown;
};

export type Course = {
  id: string;
  slug: string;
  kind: CourseKind;
  title: string;
  subtitle: string | null;
  cover_url: string | null;
  description_json: unknown;
  description_html: string | null;
  highlights: string[];
  faq: FaqItem[];
  price: number;
  sale_price: number | null;
  status: CourseStatus;
  seo_title: string | null;
  seo_description: string | null;
  sort: number;
  meta: CourseMeta;
  created_at: string;
  updated_at: string;
};

export type CourseSection = {
  id: string;
  course_id: string;
  title: string;
  meta: { color?: string; key?: string; [k: string]: unknown };
  sort: number;
};

export type LessonMeta = { no?: number; week?: string; presentation?: boolean; [k: string]: unknown };

export type Lesson = {
  id: string;
  section_id: string;
  slug: string;
  title: string;
  type: LessonType;
  video_asset_id: string | null;
  content_json: unknown;
  content_html: string | null;
  file_url: string | null;
  duration_sec: number | null;
  is_preview: boolean;
  meta: LessonMeta;
  sort: number;
};

/** Bài học rút gọn cho mục lục / landing (không có nội dung). */
export type LessonSummary = Pick<
  Lesson,
  "id" | "section_id" | "slug" | "title" | "type" | "duration_sec" | "is_preview" | "meta" | "sort" | "video_asset_id"
>;

export type SectionWithLessons<L = LessonSummary> = CourseSection & { lessons: L[] };

export type VideoAsset = {
  id: string;
  r2_prefix: string | null;
  status: VideoStatus;
  duration_sec: number | null;
  renditions: Array<{ name: string; height: number; width?: number; bandwidth?: number }>;
  source_path: string | null;
  original_filename: string | null;
  size_bytes: number | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type ClassRun = {
  id: string;
  course_id: string;
  name: string;
  start_date: string | null;
  schedule_text: string | null;
  sessions: number | null;
  location: string | null;
  capacity_min: number | null;
  capacity_max: number | null;
  price: number;
  sale_price: number | null;
  price_note: string | null;
  status: ClassRunStatus;
  sort: number;
};

export type Enrollment = {
  id: string;
  user_id: string;
  course_id: string;
  email: string | null;
  source: string;
  payment_id: string | null;
  granted_at: string;
  expires_at: string | null;
  note: string | null;
};

export type Payment = {
  id: string;
  kind: string;
  ref_id: string | null;
  user_id: string | null;
  email: string | null;
  name: string | null;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  order_code: number;
  payos_payment_link_id: string | null;
  payos_checkout_url: string | null;
  bank_memo: string | null;
  paid_at: string | null;
  expires_at: string | null;
  confirmed_by: string | null;
  created_at: string;
};

/** Mục menu khoá học cho Navbar. */
export type CourseMenuItem = {
  label: string;
  desc?: string;
  href: string;
  badge?: string;
  section?: string;
};
