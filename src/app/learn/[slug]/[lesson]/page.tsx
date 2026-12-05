import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import Icon from "@/components/icons/Icon";
import LessonView from "@/components/courses/LessonView";
import { getLearnContext, getLessonFull, getVideoAsset } from "@/lib/courses/learn";
import { sanitizeHtml } from "@/lib/courses/html";
import { formatDuration } from "@/lib/courses/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bài học", robots: { index: false, follow: false } };

export default async function LessonPage({ params }: { params: Promise<{ slug: string; lesson: string }> }) {
  const { slug, lesson: lessonSlug } = await params;
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/learn/${slug}/${lessonSlug}`)}`);

  const ctx = await getLearnContext(slug, userId);
  if (!ctx) notFound();
  const idx = ctx.lessons.findIndex((l) => l.slug === lessonSlug);
  if (idx < 0) notFound();
  const summary = ctx.lessons[idx];
  const canView = ctx.allowed || summary.is_preview;
  const prev = idx > 0 ? ctx.lessons[idx - 1] : null;
  const next = idx < ctx.lessons.length - 1 ? ctx.lessons[idx + 1] : null;

  const lesson = canView ? await getLessonFull(summary.id) : null;
  const asset = lesson?.type === "video" && lesson.video_asset_id ? await getVideoAsset(lesson.video_asset_id) : null;
  const html = lesson ? sanitizeHtml(lesson.content_html) : "";
  const progress = ctx.progress.get(summary.id);
  const doneCount = ctx.lessons.filter((l) => ctx.progress.get(l.id)?.completed_at).length;
  const pct = ctx.lessons.length ? Math.round((doneCount / ctx.lessons.length) * 100) : 0;

  const toc = (
            <nav className="py-2" aria-label="Mục lục khoá học">
              {ctx.outline.map((s) => (
                <div key={s.id} className="mb-1">
                  <div className="px-4 pt-3 pb-1.5 text-[0.7rem] uppercase tracking-[0.14em] font-bold" style={{ color: "var(--st-50)" }}>{s.title}</div>
                  <ul>
                    {s.lessons.map((l) => {
                      const active = l.id === summary.id;
                      const done = Boolean(ctx.progress.get(l.id)?.completed_at);
                      const locked = !ctx.allowed && !l.is_preview;
                      return (
                        <li key={l.id}>
                          <Link
                            href={`/learn/${ctx.course.slug}/${l.slug}`}
                            className="flex items-start gap-2.5 px-4 py-2.5 lg:py-2 text-[0.86rem] transition hover:bg-white/5"
                            style={{ background: active ? "rgba(122,169,255,0.10)" : "transparent", color: active ? "#ffffff" : "var(--st-70)", fontWeight: active ? 600 : 500 }}
                            aria-current={active ? "page" : undefined}
                          >
                            <span className="mt-0.5 flex-shrink-0" style={{ color: done ? "#5fffaa" : locked ? "var(--st-40)" : "var(--st-50)" }}>
                              <Icon name={done ? "check-circle" : locked ? "lock" : l.type === "video" ? "play" : "file-text"} size={14} />
                            </span>
                            <span className="flex-1 min-w-0 leading-snug">{l.title}</span>
                            {l.duration_sec ? <span className="text-[0.72rem] tabular-nums flex-shrink-0" style={{ color: "var(--ink-mute)" }}>{formatDuration(l.duration_sec)}</span> : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
  );

  return (
    <>
      <Navbar />
      <main className="relative max-w-[1400px] mx-auto px-4 md:px-8 pt-24 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 lg:gap-10">
          {/* MỤC LỤC - desktop */}
          <aside className="hidden lg:block lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto rounded-2xl" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
            <div className="p-4 border-b" style={{ borderColor: "var(--line)" }}>
              <Link href={`/courses/${ctx.course.slug}`} className="text-[0.95rem] font-bold text-white leading-snug hover:underline">{ctx.course.title}</Link>
              <div className="mt-3 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--st-08)" }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, #4ad6ff, #7a3dff)" }} />
              </div>
              <div className="mt-1.5 text-[0.76rem]" style={{ color: "var(--ink-mute)" }}>Đã xong {doneCount}/{ctx.lessons.length} bài · {pct}%</div>
            </div>
            {toc}
          </aside>

          {/* NỘI DUNG */}
          <section className="min-w-0">
            {/* MỤC LỤC - mobile: gập lại, mở khi cần */}
            <details className="lg:hidden group rounded-xl mb-5" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
              <summary className="flex items-center justify-between gap-3 cursor-pointer list-none px-4 min-h-[48px]">
                <span className="min-w-0">
                  <span className="block text-[0.86rem] font-semibold text-white truncate">{ctx.course.title}</span>
                  <span className="block text-[0.74rem]" style={{ color: "var(--ink-mute)" }}>Mục lục · Đã xong {doneCount}/{ctx.lessons.length} bài</span>
                </span>
                <span className="flex-shrink-0 transition-transform group-open:rotate-180" style={{ color: "#7da9ff" }}><Icon name="chevron-down" size={18} /></span>
              </summary>
              <div className="border-t max-h-[60vh] overflow-y-auto" style={{ borderColor: "var(--line)" }}>{toc}</div>
            </details>

            <div className="text-[0.76rem] mb-2" style={{ color: "var(--ink-mute)" }}>Bài {idx + 1}/{ctx.lessons.length}</div>
            <h1 className="t-h2 text-white leading-tight mb-5">{summary.title}</h1>

            {!canView ? (
              <div className="rounded-2xl p-6 md:p-8 text-center" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center mb-4" style={{ background: "rgba(20,110,245,0.12)", color: "#7da9ff" }}>
                  <Icon name="lock" size={22} />
                </div>
                <h2 className="text-[1.15rem] font-semibold text-white mb-2">Bài này dành cho học viên của khoá</h2>
                <p className="t-body mb-5" style={{ color: "var(--ink-mute)" }}>Mua khoá để mở toàn bộ bài học. Nếu đã mua, kiểm tra bạn đang đăng nhập đúng tài khoản.</p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link href={`/courses/${ctx.course.slug}#mua`} className="btn btn-primary"><Icon name="unlock" size={16} /> Mua khoá để mở bài</Link>
                  <Link href={`/courses/${ctx.course.slug}#giao-trinh`} className="btn btn-ghost">Xem giáo trình</Link>
                </div>
              </div>
            ) : (
              <LessonView
                lessonId={summary.id}
                track={ctx.allowed}
                videoAssetId={lesson?.type === "video" ? lesson.video_asset_id : null}
                videoStatus={asset?.status || null}
                html={html}
                fileUrl={lesson?.file_url || null}
                initialPosition={progress?.position_sec || 0}
                completed={Boolean(progress?.completed_at)}
                nextHref={next ? `/learn/${ctx.course.slug}/${next.slug}` : null}
                nextTitle={next?.title || null}
                prevHref={prev ? `/learn/${ctx.course.slug}/${prev.slug}` : null}
                courseHref={`/courses/${ctx.course.slug}`}
              />
            )}
          </section>
        </div>
      </main>
    </>
  );
}
