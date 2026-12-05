import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import GradientBlobs from "@/components/GradientBlobs";
import Reveal from "@/components/Reveal";
import Icon, { type IconName } from "@/components/icons/Icon";
import { getActiveClassRunsFor, listPublishedCourses, safeQuery } from "@/lib/courses/db";
import { CLASS_RUN_STATUS, classRunCapacityText, classRunStartText, courseHref, effectivePrice, formatVnd, hasDiscount } from "@/lib/courses/format";
import type { ClassRun, Course } from "@/lib/courses/types";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";
const PERSON_ID = "https://www.nguyenducquang.website/#person";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Khoá học Marketing / Ecom thực chiến - online và offline",
  description:
    "Lớp offline Foundation Ecommerce tại Hà Nội và các khoá online tự học về TMĐT, quảng cáo, P&L. Học từ thực chiến, đầu ra cụ thể, không lý thuyết suông.",
  alternates: { canonical: "/courses" },
  openGraph: {
    type: "website",
    title: "Khoá học của Nguyễn Đức Quảng",
    description: "Lớp offline + khoá online cho sinh viên và junior marketer muốn làm Ecom thật.",
    url: `${SITE_URL}/courses`,
  },
};

const FAQS = [
  {
    q: "Lớp offline và khoá online khác nhau thế nào?",
    a: "Lớp offline học trực tiếp tại Hà Nội theo nhóm nhỏ 5-7 người, có bài thu hoạch, feedback 1-1 và mentoring sau khoá. Khoá online là video tự học, xem lại không giới hạn, phù hợp để nắm nhanh 1 kỹ năng cụ thể.",
  },
  {
    q: "Mình là sinh viên, chưa từng làm Marketing, học được không?",
    a: "Được. Foundation Ecommerce thiết kế cho người mới, không yêu cầu kiến thức nền. Chỉ cần laptop, biết Excel cơ bản và cam kết theo đủ lịch học.",
  },
  {
    q: "Đăng ký lớp offline như thế nào?",
    a: "Điền form đăng ký trên trang khoá học. Mình liên hệ trong 24 giờ để đặt lịch quick meet 15 phút. Chỉ chuyển khoản khi 2 bên cùng thấy phù hợp.",
  },
  {
    q: "Mua khoá online xong học ở đâu?",
    a: "Thanh toán xong, khoá xuất hiện trong mục Tài khoản -> Khoá học của tôi. Bạn đăng nhập đúng tài khoản đã mua để vào học, hệ thống tự nhớ bài đang xem.",
  },
  {
    q: "Học xong có giới thiệu việc làm không?",
    a: "Không cam kết việc làm. Nhưng lớp offline có 3 tháng mentoring sau khoá: định hướng career, review CV, hỗ trợ apply công việc.",
  },
];

function accentOf(c: Course): string {
  const a = c.meta?.accent;
  return typeof a === "string" && /^#[0-9a-f]{6}$/i.test(a) ? a : "#146ef5";
}

function iconOf(c: Course): IconName {
  return c.kind === "offline" ? "graduation-cap" : "play";
}

export default async function CoursesPage() {
  const courses = await safeQuery(() => listPublishedCourses(), [] as Course[], "courses-page");
  const offline = courses.filter((c) => c.kind === "offline");
  const online = courses.filter((c) => c.kind === "online");
  const runs = await safeQuery(() => getActiveClassRunsFor(offline.map((c) => c.id)), new Map<string, ClassRun[]>(), "courses-runs");

  const courseListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: courses.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Course",
        name: c.title,
        description: c.subtitle || c.title,
        provider: { "@id": PERSON_ID },
        url: `${SITE_URL}${courseHref(c)}`,
      },
    })),
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Khoá học", item: `${SITE_URL}/courses` },
    ],
  };

  return (
    <>
      <Navbar />
      <main>
        {courses.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(courseListLd) }} />}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />

        {/* HERO */}
        <section className="relative overflow-hidden border-b" style={{ borderColor: "var(--line)" }}>
          <div className="grid-pattern" />
          <GradientBlobs blobs={[
            { variant: "blue", size: 500, top: "-15%", right: "-5%" },
            { variant: "purple", size: 450, bottom: "-30%", left: "-5%", delay: "2s" },
          ]} />
          <div className="relative max-w-[1200px] mx-auto px-6 md:px-10 pt-28 pb-12 md:pt-32 md:pb-16">
            <div className="section-tag">Khoá học</div>
            <h1 className="t-h1 leading-[1.05] text-white mb-4 max-w-[900px]">
              Học Marketing / Ecom <span className="grad-text">từ thực chiến - không lý thuyết suông</span>
            </h1>
            <p className="t-body-lg max-w-[700px] mb-6" style={{ color: "var(--ink-soft)" }}>
              Lớp offline nhóm nhỏ tại Hà Nội và khoá online tự học. Thiết kế cho <strong className="text-white">sinh viên năm cuối, người mới đi làm và junior marketer</strong> muốn vào ngành Marketing/Ecom một cách đúng đắn.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#offline" className="btn btn-primary">Lớp offline</a>
              <a href="#online" className="btn btn-ghost">Khoá online</a>
              <Link href="/account/courses" className="btn btn-ghost">Khoá học của tôi</Link>
            </div>
          </div>
        </section>

        {/* OFFLINE */}
        <section id="offline" className="relative scroll-mt-24">
          <div className="max-w-[1200px] mx-auto px-6 md:px-10 py-16 md:py-20">
            <Reveal>
              <div className="mb-10">
                <div className="section-tag">Offline · Hà Nội</div>
                <h2 className="t-h2 text-white leading-tight">Lớp học trực tiếp, nhóm nhỏ</h2>
                <p className="t-body mt-2 max-w-[620px]" style={{ color: "var(--ink-mute)" }}>
                  Học cùng trainer và 5-7 bạn, có bài thu hoạch, phản biện trực tiếp và mentoring sau khoá. Phù hợp người muốn cam kết thời gian để có đầu ra cụ thể.
                </p>
              </div>
            </Reveal>

            {offline.length === 0 ? (
              <EmptyBox text="Lịch lớp offline mới đang được chốt. Quay lại sau ít ngày nhé." />
            ) : (
              <div className={`grid grid-cols-1 gap-5 ${offline.length > 1 ? "lg:grid-cols-2" : "max-w-[760px] mx-auto"}`}>
                {offline.map((c) => (
                  <OfflineCard key={c.id} course={c} run={(runs.get(c.id) || []).find((r) => r.status === "open") || (runs.get(c.id) || [])[0] || null} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ONLINE */}
        <section id="online" className="relative border-t scroll-mt-24" style={{ borderColor: "var(--line)" }}>
          <div className="max-w-[1200px] mx-auto px-6 md:px-10 py-16 md:py-20">
            <Reveal>
              <div className="mb-10">
                <div className="section-tag">Online · Tự học</div>
                <h2 className="t-h2 text-white leading-tight">Khoá online xem lại không giới hạn</h2>
                <p className="t-body mt-2 max-w-[620px]" style={{ color: "var(--ink-mute)" }}>
                  Video bài giảng chia theo chương, có bài xem thử, hệ thống nhớ tiến độ. Mua 1 lần, học theo nhịp của bạn.
                </p>
              </div>
            </Reveal>

            {online.length === 0 ? (
              <EmptyBox text="Các khoá online đang được quay và hoàn thiện. Theo dõi trang này hoặc đăng ký lớp offline trước." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {online.map((c) => <OnlineCard key={c.id} course={c} />)}
              </div>
            )}
          </div>
        </section>

        {/* FAQ */}
        <section className="relative border-t" style={{ borderColor: "var(--line)" }}>
          <div className="max-w-[860px] mx-auto px-6 md:px-10 py-16 md:py-20">
            <Reveal>
              <div className="text-center mb-10">
                <div className="section-tag mx-auto">FAQ</div>
                <h2 className="t-h2 text-white">Câu hỏi thường gặp</h2>
              </div>
            </Reveal>
            <div className="flex flex-col gap-3">
              {FAQS.map((f, i) => (
                <details key={i} className="group rounded-xl p-5" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
                  <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-[0.98rem] font-semibold text-white">
                    {f.q}
                    <span className="flex-shrink-0 transition-transform group-open:rotate-180" style={{ color: "#7da9ff" }}>
                      <Icon name="chevron-down" size={18} />
                    </span>
                  </summary>
                  <p className="mt-3 text-[0.9rem] leading-[1.7]" style={{ color: "var(--ink-soft)" }}>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl p-8 text-center" style={{ background: "var(--st-03)", border: "1px dashed var(--st-15)" }}>
      <p className="t-body" style={{ color: "var(--ink-mute)" }}>{text}</p>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[0.74rem]" style={{ background: "var(--st-04)", border: "1px solid var(--st-08)", color: "var(--st-70)" }}>
      {children}
    </span>
  );
}

function OfflineCard({ course: c, run }: { course: Course; run: ClassRun | null }) {
  const color = accentOf(c);
  const st = run ? CLASS_RUN_STATUS[run.status] : null;
  const priceSrc = run || c;
  const cap = run ? classRunCapacityText(run) : "";
  return (
    <div className="rounded-2xl p-6 md:p-7 flex flex-col" style={{ background: `${color}08`, border: `1px solid ${color}55`, boxShadow: `0 8px 30px ${color}15` }}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${color}18`, border: `1px solid ${color}40`, color }}>
          <Icon name={iconOf(c)} size={20} />
        </div>
        {st && (
          <span className="text-[0.65rem] font-bold uppercase tracking-[0.14em] px-2 py-1 rounded-md flex-shrink-0" style={{ background: `${st.color}15`, color: st.color, border: `1px solid ${st.color}40` }}>
            {st.short}{run ? ` · ${run.name}` : ""}
          </span>
        )}
      </div>

      <h3 className="text-[1.3rem] font-extrabold text-white leading-tight mb-1.5">{c.title}</h3>
      {c.subtitle && <p className="text-[0.9rem] font-semibold mb-3" style={{ color }}>{c.subtitle}</p>}

      <div className="flex flex-wrap gap-2 mb-4">
        {c.meta?.duration_text && <Chip><Icon name="clock" size={12} />{String(c.meta.duration_text)}</Chip>}
        {run && <Chip><Icon name="calendar" size={12} />{classRunStartText(run)}</Chip>}
        {cap && <Chip><Icon name="users" size={12} />{cap}</Chip>}
        {run?.location && <Chip><Icon name="map-pin" size={12} />{run.location.split("(")[0].trim()}</Chip>}
      </div>

      {c.highlights.length > 0 && (
        <>
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.14em] mb-2" style={{ color: "var(--st-50)" }}>Bạn sẽ học được</div>
          <ul className="flex flex-col gap-1.5 mb-5 list-none">
            {c.highlights.slice(0, 4).map((h) => (
              <li key={h} className="flex items-start gap-2 text-[0.86rem]" style={{ color: "var(--st-80)" }}>
                <span className="mt-1 flex-shrink-0"><Icon name="check" size={12} color="#5fffaa" strokeWidth={3} /></span>
                <span className="leading-snug">{h}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-auto pt-4 flex items-end justify-between gap-3 flex-wrap" style={{ borderTop: "1px solid var(--st-06)" }}>
        <PriceBlock price={priceSrc.price} sale={priceSrc.sale_price} />
        <Link href={courseHref(c)} className="btn btn-primary text-[0.88rem]">
          Xem chi tiết và đăng ký
        </Link>
      </div>
    </div>
  );
}

function OnlineCard({ course: c }: { course: Course }) {
  const color = accentOf(c);
  return (
    <Link href={courseHref(c)} className="group rounded-2xl overflow-hidden flex flex-col transition-transform hover:-translate-y-1" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
      <div className="relative aspect-video overflow-hidden" style={{ background: `linear-gradient(135deg, ${color}33, rgba(122,61,255,0.25))` }}>
        {c.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.cover_url} alt={c.title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" style={{ color: "white" }}>
            <Icon name="play" size={40} />
          </div>
        )}
      </div>
      <div className="p-5 flex flex-col flex-1">
        <h3 className="text-[1.1rem] font-bold text-white leading-snug mb-1.5">{c.title}</h3>
        {c.subtitle && <p className="text-[0.86rem] leading-snug mb-3" style={{ color: "var(--ink-mute)" }}>{c.subtitle}</p>}
        <div className="flex flex-wrap gap-2 mb-4">
          {c.meta?.duration_text && <Chip><Icon name="video" size={12} />{String(c.meta.duration_text)}</Chip>}
        </div>
        <div className="mt-auto flex items-end justify-between gap-3">
          <PriceBlock price={c.price} sale={c.sale_price} />
          <span className="text-[0.85rem] font-semibold inline-flex items-center gap-1" style={{ color: "#7da9ff" }}>
            Xem khoá <Icon name="arrow-right" size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}

function PriceBlock({ price, sale }: { price: number; sale: number | null }) {
  const p = { price, sale_price: sale };
  const eff = effectivePrice(p);
  return (
    <div>
      <div className="text-[0.7rem] uppercase tracking-[0.14em] font-bold" style={{ color: "var(--st-50)" }}>Học phí</div>
      <div className="flex items-baseline gap-2 mt-0.5">
        <span className="text-[1.15rem] font-extrabold text-white">{eff > 0 ? formatVnd(eff) : "Miễn phí"}</span>
        {hasDiscount(p) && <span className="text-[0.82rem] line-through" style={{ color: "var(--ink-mute)" }}>{formatVnd(price)}</span>}
      </div>
    </div>
  );
}
