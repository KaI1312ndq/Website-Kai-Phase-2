import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/icons/Icon";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isEnrollmentActive, listUserEnrollments, safeQuery } from "@/lib/courses/db";
import { formatDateVi } from "@/lib/courses/format";
import type { Course, Enrollment } from "@/lib/courses/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Khoá học của tôi", robots: { index: false, follow: false } };

type Row = Enrollment & { course: Course | null; total: number; done: number };

async function loadRows(userId: string): Promise<Row[]> {
  const enrs = (await listUserEnrollments(userId)).filter((e) => e.course);
  if (enrs.length === 0) return [];
  const sb = getSupabaseAdmin();
  const courseIds = enrs.map((e) => e.course_id);
  const { data: sections } = await sb.from("course_sections").select("id, course_id").in("course_id", courseIds);
  const courseBySection = new Map((sections || []).map((s) => [String(s.id), String(s.course_id)]));
  const sectionIds = Array.from(courseBySection.keys());
  const { data: lessons } = sectionIds.length
    ? await sb.from("lessons").select("id, section_id").in("section_id", sectionIds)
    : { data: [] as Array<{ id: string; section_id: string }> };
  const courseByLesson = new Map((lessons || []).map((l) => [String(l.id), courseBySection.get(String(l.section_id)) || ""]));
  const { data: progress } = courseByLesson.size
    ? await sb.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", userId).in("lesson_id", Array.from(courseByLesson.keys())).not("completed_at", "is", null)
    : { data: [] as Array<{ lesson_id: string; completed_at: string }> };

  const total = new Map<string, number>();
  for (const c of courseByLesson.values()) total.set(c, (total.get(c) || 0) + 1);
  const done = new Map<string, number>();
  for (const p of progress || []) {
    const c = courseByLesson.get(String(p.lesson_id));
    if (c) done.set(c, (done.get(c) || 0) + 1);
  }
  return enrs.map((e) => ({ ...e, total: total.get(e.course_id) || 0, done: done.get(e.course_id) || 0 }));
}

export default async function MyCoursesPage() {
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent("/account/courses")}`);
  const rows = await safeQuery(() => loadRows(userId), [] as Row[], "my-courses");

  return (
    <>
      <Navbar />
      <main className="relative max-w-[1100px] mx-auto px-6 md:px-10 pt-28 pb-20 md:pt-32">
        <Link href="/account" className="inline-flex items-center gap-1.5 text-[0.84rem] mb-4" style={{ color: "var(--ink-mute)" }}>
          <Icon name="arrow-left" size={14} /> Tài khoản
        </Link>
        <div className="section-tag">Học tập</div>
        <h1 className="t-h1 leading-[1.1] text-white mb-3">Khoá học của tôi</h1>
        <p className="t-body-lg mb-10 max-w-[620px]" style={{ color: "var(--ink-soft)" }}>
          Các khoá bạn đã sở hữu. Bấm vào để học tiếp đúng bài đang xem dở.
        </p>

        {rows.length === 0 ? (
          <div className="rounded-2xl p-8 text-center" style={{ background: "var(--st-03)", border: "1px dashed var(--st-15)" }}>
            <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center mb-4" style={{ background: "rgba(20,110,245,0.12)", color: "#7da9ff" }}>
              <Icon name="graduation-cap" size={22} />
            </div>
            <p className="t-body mb-5" style={{ color: "var(--ink-mute)" }}>Bạn chưa có khoá học nào. Đã thanh toán mà chưa thấy khoá? Kiểm tra đang đăng nhập đúng tài khoản đã mua.</p>
            <Link href="/courses" className="btn btn-primary">Khám phá khoá học</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {rows.map((r) => {
              const c = r.course as Course;
              const active = isEnrollmentActive(r);
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 0;
              return (
                <div key={r.id} className="rounded-2xl p-6 flex flex-col" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h2 className="text-[1.1rem] font-bold text-white leading-snug">{c.title}</h2>
                    <span className="text-[0.66rem] font-bold uppercase tracking-[0.12em] px-2 py-0.5 rounded flex-shrink-0" style={{ background: "var(--st-04)", border: "1px solid var(--st-08)", color: "var(--st-70)" }}>
                      {c.kind === "online" ? "Online" : "Offline"}
                    </span>
                  </div>
                  {c.subtitle && <p className="text-[0.86rem] mb-4" style={{ color: "var(--ink-mute)" }}>{c.subtitle}</p>}
                  {r.total > 0 && (
                    <div className="mb-4">
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--st-08)" }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, #4ad6ff, #7a3dff)" }} />
                      </div>
                      <div className="mt-1.5 text-[0.78rem]" style={{ color: "var(--ink-mute)" }}>Đã xong {r.done}/{r.total} bài · {pct}%</div>
                    </div>
                  )}
                  <div className="text-[0.78rem] mb-5" style={{ color: "var(--ink-mute)" }}>
                    Sở hữu từ {formatDateVi(r.granted_at)}{r.expires_at ? ` · ${active ? "hết hạn" : "đã hết hạn"} ${formatDateVi(r.expires_at)}` : " · không giới hạn"}
                  </div>
                  <div className="mt-auto">
                    {active ? (
                      <Link href={`/learn/${c.slug}`} className="btn btn-primary text-[0.88rem]">
                        <Icon name="play" size={15} /> {r.done > 0 ? "Học tiếp" : "Bắt đầu học"}
                      </Link>
                    ) : (
                      <Link href={`/courses/${c.slug}`} className="btn btn-ghost text-[0.88rem]">Gia hạn khoá học</Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
