// Dữ liệu trang /ecom-foundation lấy từ DB (course + class_run đang mở + giáo trình).
// DB lỗi / chưa áp migration -> dùng dữ liệu dự phòng từ course-data.ts với giá Kai đã chốt.
import "server-only";
import { cache } from "react";
import { COURSE, FAQS, MODULES, OUTCOMES, SESSIONS } from "@/lib/course-data";
import { getActiveClassRuns, getCourseBySlug, getCourseOutline, safeQuery } from "./db";
import { extractListItems } from "./html";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ClassRunLite } from "@/components/courses/ClassRunStatus";
import type { FaqItem } from "./types";

export const ECOM_SLUG = "ecom-foundation";

export type EcomModule = { key: string; name: string; color: string };
export type EcomSession = { no: number; week: string; moduleKey: string; title: string; bullets: string[]; isPresentation: boolean };

export type EcomFoundationData = {
  title: string;
  description: string;
  seoTitle: string | null;
  seoDescription: string | null;
  run: ClassRunLite | null;
  runs: ClassRunLite[];
  price: number;
  salePrice: number | null;
  modules: EcomModule[];
  sessions: EcomSession[];
  outcomes: Array<{ title: string; sub: string }>;
  faq: FaqItem[];
  updatedAt: string | null;
};

const FALLBACK_RUN: ClassRunLite = {
  id: "",
  name: COURSE.cohort.label,
  start_date: null,
  schedule_text: "2 buổi/tuần × 6 tuần · 19h-22h ngoài giờ hành chính",
  sessions: 12,
  location: "Khu Thanh Xuân, Hà Nội (chốt địa điểm sau khi đủ học viên)",
  capacity_min: 5,
  capacity_max: 7,
  price: 6_000_000,
  sale_price: 4_000_000,
  price_note: "Khai giảng khi đủ 5 học viên. Chuyển khoản sau quick meet 15 phút.",
  status: "open",
};

function fallback(): EcomFoundationData {
  return {
    title: COURSE.name,
    description: "Khoá foundation về thương mại điện tử cho người mới và marketer trẻ.",
    seoTitle: null,
    seoDescription: null,
    run: FALLBACK_RUN,
    runs: [FALLBACK_RUN],
    price: 6_000_000,
    salePrice: 4_000_000,
    modules: (Object.keys(MODULES) as Array<keyof typeof MODULES>).map((k) => ({ key: k, name: MODULES[k].name, color: MODULES[k].color })),
    sessions: SESSIONS.map((s) => ({ no: s.no, week: s.week, moduleKey: s.module, title: s.title, bullets: s.bullets, isPresentation: Boolean(s.isPresentation) })),
    outcomes: OUTCOMES.map((o) => ({ title: o.title, sub: o.sub })),
    faq: FAQS,
    updatedAt: null,
  };
}

function splitHighlight(h: string): { title: string; sub: string } {
  const i = h.indexOf(" - ");
  return i > 0 ? { title: h.slice(0, i).trim(), sub: h.slice(i + 3).trim() } : { title: h.trim(), sub: "" };
}

const PALETTE = ["#4ad6ff", "#7da9ff", "#a78bff", "#ed52cb", "#ffae13", "#5fffaa"];

export const getEcomFoundationData = cache(async (): Promise<EcomFoundationData> =>
  safeQuery(
    async () => {
      const course = await getCourseBySlug(ECOM_SLUG);
      if (!course) return fallback();
      const [runs, outline] = await Promise.all([getActiveClassRuns(course.id), getCourseOutline(course.id)]);
      const fb = fallback();
      const lite: ClassRunLite[] = runs.map((r) => ({
        id: r.id, name: r.name, start_date: r.start_date, schedule_text: r.schedule_text, sessions: r.sessions, location: r.location,
        capacity_min: r.capacity_min, capacity_max: r.capacity_max, price: r.price, sale_price: r.sale_price, price_note: r.price_note, status: r.status,
      }));
      const run = lite.find((r) => r.status === "open") || lite[0] || null;

      const modules: EcomModule[] = outline.map((s, i) => ({
        key: s.id,
        name: s.title,
        color: (typeof s.meta?.color === "string" && s.meta.color) || PALETTE[i % PALETTE.length],
      }));

      // Bullets lấy từ <li> trong content_html -> cần nội dung bài, truy vấn riêng.
      const lessonIds = outline.flatMap((s) => s.lessons.map((l) => l.id));
      let htmlById = new Map<string, string>();
      if (lessonIds.length) {
        const { data } = await getSupabaseAdmin().from("lessons").select("id, content_html").in("id", lessonIds);
        htmlById = new Map((data || []).map((r) => [String(r.id), String(r.content_html || "")]));
      }
      let seq = 0;
      const sessions: EcomSession[] = outline
        .flatMap((s) => s.lessons.map((l) => ({ s, l })))
        .map(({ s, l }) => {
          seq++;
          const no = Number(l.meta?.no) || seq;
          return {
            no,
            week: typeof l.meta?.week === "string" ? l.meta.week : `Buổi ${no}`,
            moduleKey: s.id,
            title: l.title,
            bullets: extractListItems(htmlById.get(l.id)),
            isPresentation: Boolean(l.meta?.presentation),
          };
        })
        .sort((a, b) => a.no - b.no);

      return {
        title: course.title,
        description: course.subtitle || fb.description,
        seoTitle: course.seo_title,
        seoDescription: course.seo_description,
        run,
        runs: lite,
        price: run ? run.price : course.price,
        salePrice: run ? run.sale_price : course.sale_price,
        modules: modules.length ? modules : fb.modules,
        sessions: sessions.length ? sessions : fb.sessions,
        outcomes: course.highlights.length ? course.highlights.map(splitHighlight) : fb.outcomes,
        faq: course.faq.length ? course.faq : fb.faq,
        updatedAt: course.updated_at,
      };
    },
    fallback(),
    "ecom-foundation",
  ),
);
