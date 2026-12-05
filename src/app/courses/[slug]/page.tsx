import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import GradientBlobs from "@/components/GradientBlobs";
import Icon from "@/components/icons/Icon";
import BuyBox from "@/components/courses/BuyBox";
import PreviewButton from "@/components/courses/PreviewButton";
import ClassRunStatus from "@/components/courses/ClassRunStatus";
import ApplyForm from "@/components/ApplyForm";
import { flattenLessons, getActiveClassRuns, getCourseBySlug, getCourseOutline, safeQuery, totalDuration } from "@/lib/courses/db";
import { classRunStartText, effectivePrice, formatDuration, formatTotalDuration, formatVnd, hasDiscount } from "@/lib/courses/format";
import { htmlToText, sanitizeHtml } from "@/lib/courses/html";
import type { ClassRun, Course, SectionWithLessons } from "@/lib/courses/types";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";
const PERSON_ID = "https://www.nguyenducquang.website/#person";

export const revalidate = 300;

type Params = { slug: string };

async function load(slug: string) {
  return safeQuery(() => getCourseBySlug(slug), null as Course | null, "course-landing");
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const c = await load(slug);
  if (!c) return { title: "Không tìm thấy khoá học", robots: { index: false } };
  const title = c.seo_title || c.title;
  const description = c.seo_description || c.subtitle || htmlToText(c.description_html, 160) || c.title;
  const url = `${SITE_URL}/courses/${c.slug}`;
  return {
    title,
    description,
    alternates: { canonical: `/courses/${c.slug}` },
    openGraph: { type: "website", locale: "vi_VN", title, description, url, ...(c.cover_url ? { images: [{ url: c.cover_url }] } : {}) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function CourseLandingPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const course = await load(slug);
  if (!course) notFound();
  const landing = typeof course.meta?.landing_path === "string" ? course.meta.landing_path : "";
  if (landing && landing !== `/courses/${course.slug}`) redirect(landing);

  const outline = await safeQuery(() => getCourseOutline(course.id), [] as SectionWithLessons[], "course-outline");
  const runs = course.kind === "offline" ? await safeQuery(() => getActiveClassRuns(course.id), [] as ClassRun[], "course-runs") : [];
  const lessons = flattenLessons(outline);
  const total = totalDuration(outline);
  const price = effectivePrice(course);
  const discounted = hasDiscount(course);
  const pct = discounted && course.price > 0 ? Math.round((1 - price / course.price) * 100) : 0;
  const url = `${SITE_URL}/courses/${course.slug}`;
  const descHtml = sanitizeHtml(course.description_html);
  const firstRun = runs.find((r) => r.status === "open") || runs[0] || null;

  const courseLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.seo_description || course.subtitle || htmlToText(course.description_html, 300) || course.title,
    url,
    inLanguage: "vi-VN",
    provider: { "@id": PERSON_ID },
    ...(course.cover_url ? { image: course.cover_url } : {}),
    offers: {
      "@type": "Offer",
      price: String(price),
      priceCurrency: "VND",
      availability: "https://schema.org/InStock",
      url,
      category: price > 0 ? "Paid" : "Free",
    },
    hasCourseInstance: [
      course.kind === "online"
        ? {
            "@type": "CourseInstance",
            courseMode: "Online",
            courseWorkload: total > 0 ? `PT${Math.max(1, Math.round(total / 60))}M` : undefined,
            instructor: { "@id": PERSON_ID },
          }
        : {
            "@type": "CourseInstance",
            courseMode: "Offline",
            ...(firstRun?.start_date && new Date(`${firstRun.start_date}T00:00:00+07:00`).getTime() > Date.now() ? { startDate: firstRun.start_date } : {}),
            ...(firstRun?.location ? { location: { "@type": "Place", name: firstRun.location } } : {}),
            instructor: { "@id": PERSON_ID },
          },
    ],
    ...(outline.length > 0 ? { syllabusSections: outline.map((s) => ({ "@type": "Syllabus", name: s.title })) } : {}),
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Khoá học", item: `${SITE_URL}/courses` },
      { "@type": "ListItem", position: 3, name: course.title, item: url },
    ],
  };
  const faqLd = course.faq.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: course.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  } : null;

  const perks = course.kind === "online"
    ? [
        `${lessons.length} bài học${total > 0 ? ` · ${formatTotalDuration(total)} video` : ""}`,
        "Xem lại không giới hạn, học trên điện thoại và máy tính",
        "Hệ thống nhớ bài đang xem và tiến độ",
        "Cập nhật nội dung mới miễn phí",
      ]
    : [];

  return (
    <>
      <Navbar />
      <main>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(courseLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
        {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

        {/* HERO */}
        <section className="relative overflow-hidden border-b" style={{ borderColor: "var(--line)" }}>
          <div className="grid-pattern" />
          <GradientBlobs blobs={[
            { variant: "blue", size: 480, top: "-15%", right: "-5%" },
            { variant: "purple", size: 420, bottom: "-30%", left: "-5%", delay: "2s" },
          ]} />
          <div className="relative max-w-[1400px] mx-auto px-6 md:px-10 pt-28 pb-12 md:pt-32 md:pb-16">
            <nav className="flex items-center gap-1.5 text-[0.8rem] mb-5" style={{ color: "var(--ink-mute)" }} aria-label="Breadcrumb">
              <Link href="/" className="hover:underline">Trang chủ</Link>
              <Icon name="chevron-right" size={12} />
              <Link href="/courses" className="hover:underline">Khoá học</Link>
              <Icon name="chevron-right" size={12} />
              <span className="truncate" style={{ color: "var(--ink-soft)" }}>{course.title}</span>
            </nav>
            <div className="section-tag">{course.kind === "online" ? "Khoá online" : "Lớp offline"}</div>
            <h1 className="t-h1 leading-[1.08] text-white mb-4 max-w-[900px]">{course.title}</h1>
            {course.subtitle && <p className="t-body-lg max-w-[720px] mb-6" style={{ color: "var(--ink-soft)" }}>{course.subtitle}</p>}
            <div className="flex flex-wrap gap-2">
              {course.kind === "online" && lessons.length > 0 && <Chip icon="list">{lessons.length} bài học</Chip>}
              {total > 0 && <Chip icon="video">{formatTotalDuration(total)} video</Chip>}
              {course.meta?.level && <Chip icon="layers">{String(course.meta.level)}</Chip>}
              {course.meta?.duration_text && <Chip icon="clock">{String(course.meta.duration_text)}</Chip>}
              {firstRun && <Chip icon="calendar">{classRunStartText(firstRun)}</Chip>}
            </div>
            {/* Mobile: giá + CTA ngay đầu trang (hộp mua nằm cuối trang trên điện thoại) */}
            <div className="lg:hidden mt-6 flex items-center justify-between gap-4 rounded-xl p-4" style={{ background: "var(--st-04)", border: "1px solid var(--st-08)" }}>
              <div className="min-w-0">
                {discounted && <div className="text-[0.8rem] line-through" style={{ color: "var(--ink-mute)" }}>{formatVnd(course.price)}</div>}
                <div className="text-[1.35rem] font-bold leading-tight grad-text">{price > 0 ? formatVnd(price) : "Miễn phí"}</div>
              </div>
              <a href={course.kind === "online" ? "#mua" : "#apply"} className="btn btn-primary flex-shrink-0">
                {course.kind === "online" ? (price > 0 ? "Mua khoá" : "Đăng ký học") : "Đăng ký giữ chỗ"}
              </a>
            </div>
          </div>
        </section>

        <div className="max-w-[1400px] mx-auto px-6 md:px-10 py-12 md:py-16 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-10 lg:gap-12">
          <div className="min-w-0 space-y-14">
            {course.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={course.cover_url} alt={course.title} className="w-full rounded-2xl aspect-video object-cover" style={{ border: "1px solid var(--line)" }} />
            )}

            {course.highlights.length > 0 && (
              <section>
                <h2 className="t-h3 text-white mb-5">Bạn sẽ học được gì</h2>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {course.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5 rounded-xl p-4" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                      <span className="mt-0.5 flex-shrink-0"><Icon name="check-circle" size={16} color="#5fffaa" /></span>
                      <span className="text-[0.92rem] leading-snug" style={{ color: "var(--ink-soft)" }}>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {descHtml && (
              <section>
                <h2 className="t-h3 text-white mb-4">Giới thiệu khoá học</h2>
                <div className="prose-ndq" dangerouslySetInnerHTML={{ __html: descHtml }} />
              </section>
            )}

            {outline.length > 0 && (
              <section id="giao-trinh" className="scroll-mt-24">
                <div className="flex items-end justify-between gap-3 mb-5 flex-wrap">
                  <h2 className="t-h3 text-white">Giáo trình</h2>
                  <div className="text-[0.84rem]" style={{ color: "var(--ink-mute)" }}>
                    {outline.length} chương · {lessons.length} bài{total > 0 ? ` · ${formatTotalDuration(total)}` : ""}
                  </div>
                </div>
                {course.kind === "online" && price > 0 && lessons.some((l) => !l.is_preview) && (
                  <p className="flex items-center gap-2 text-[0.82rem] mb-4" style={{ color: "var(--ink-mute)" }}>
                    <Icon name="lock" size={13} /> Bài có biểu tượng khoá mở sau khi mua khoá.{lessons.some((l) => l.is_preview) ? " Bài đánh dấu Xem thử học miễn phí." : ""}
                  </p>
                )}
                <div className="flex flex-col gap-3">
                  {outline.map((s, i) => (
                    <details key={s.id} open={i === 0} className="group rounded-xl overflow-hidden" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                      <summary className="flex items-center justify-between gap-3 cursor-pointer list-none px-5 py-4">
                        <div className="min-w-0">
                          <div className="text-[0.98rem] font-semibold text-white">{s.title}</div>
                          <div className="text-[0.78rem] mt-0.5" style={{ color: "var(--ink-mute)" }}>{s.lessons.length} bài</div>
                        </div>
                        <span className="flex-shrink-0 transition-transform group-open:rotate-180" style={{ color: "#7da9ff" }}><Icon name="chevron-down" size={18} /></span>
                      </summary>
                      <ul className="border-t" style={{ borderColor: "var(--line)" }}>
                        {s.lessons.map((l) => (
                          <li key={l.id} className="flex items-center gap-3 px-5 py-3 border-b last:border-b-0" style={{ borderColor: "var(--st-06)" }}>
                            <span className="flex-shrink-0" style={{ color: l.is_preview ? "#5fffaa" : "var(--st-45)" }} aria-label={l.is_preview || course.kind !== "online" ? undefined : "Mở sau khi mua"}>
                              <Icon name={course.kind === "online" && !l.is_preview ? "lock" : l.type === "video" ? "play" : "file-text"} size={15} />
                            </span>
                            <span className="flex-1 min-w-0 text-[0.9rem] truncate" style={{ color: "var(--ink-soft)" }}>{l.title}</span>
                            {l.is_preview && l.type === "video" && l.video_asset_id && course.kind === "online" && (
                              <PreviewButton assetId={l.video_asset_id} title={l.title} />
                            )}
                            {l.is_preview && l.type !== "video" && course.kind === "online" && (
                              <Link href={`/learn/${course.slug}/${l.slug}`} className="text-[0.72rem] font-semibold" style={{ color: "#5fffaa" }}>Đọc thử</Link>
                            )}
                            {l.duration_sec ? <span className="text-[0.78rem] tabular-nums flex-shrink-0" style={{ color: "var(--ink-mute)" }}>{formatDuration(l.duration_sec)}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {course.faq.length > 0 && (
              <section>
                <h2 className="t-h3 text-white mb-5">Câu hỏi thường gặp</h2>
                <div className="flex flex-col gap-3">
                  {course.faq.map((f, i) => (
                    <details key={i} className="group rounded-xl p-5" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                      <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-[0.95rem] font-semibold text-white">
                        {f.q}
                        <span className="flex-shrink-0 transition-transform group-open:rotate-180" style={{ color: "#7da9ff" }}><Icon name="chevron-down" size={18} /></span>
                      </summary>
                      <p className="mt-3 text-[0.9rem] leading-[1.7]" style={{ color: "var(--ink-soft)" }}>{f.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {course.kind === "offline" && (
              <section id="apply" className="scroll-mt-24">
                <h2 className="t-h3 text-white mb-5">Đăng ký lớp</h2>
                <ApplyForm
                  courseSlug={course.slug}
                  runs={runs.map((r) => ({ id: r.id, name: r.name, status: r.status, note: classRunStartText(r) }))}
                  sessionsCount={firstRun?.sessions || lessons.length || 12}
                />
              </section>
            )}
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start space-y-4">
            {course.kind === "online" ? (
              <BuyBox
                slug={course.slug}
                priceText={price > 0 ? formatVnd(price) : "Miễn phí"}
                oldPriceText={discounted ? formatVnd(course.price) : undefined}
                discountPct={pct}
                isFree={price <= 0}
                perks={perks}
              />
            ) : (
              <div className="rounded-2xl p-6" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                <div className="text-[0.7rem] uppercase tracking-[0.14em] font-bold mb-1" style={{ color: "var(--st-50)" }}>Học phí</div>
                {discounted && <div className="text-[0.95rem] line-through" style={{ color: "var(--ink-mute)" }}>{formatVnd(course.price)}</div>}
                <div className="text-[2rem] font-bold leading-none grad-text mb-4">{price > 0 ? formatVnd(price) : "Miễn phí"}</div>
                {firstRun && <div className="mb-4"><ClassRunStatus run={firstRun} variant="compact" /></div>}
                <a href="#apply" className="btn btn-primary w-full justify-center">Đăng ký giữ chỗ</a>
              </div>
            )}
            <Link href="/courses" className="flex items-center gap-1.5 text-[0.84rem] px-1" style={{ color: "var(--ink-mute)" }}>
              <Icon name="arrow-left" size={14} /> Xem các khoá khác
            </Link>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Chip({ icon, children }: { icon: "list" | "video" | "layers" | "clock" | "calendar"; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[0.8rem]" style={{ background: "var(--st-04)", border: "1px solid var(--st-08)", color: "var(--st-70)" }}>
      <Icon name={icon} size={13} />
      {children}
    </span>
  );
}
