import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon, { type IconName } from "@/components/icons/Icon";
import { SITE_URL, PERSON_ID, PERSON_NAME, PERSON_SAME_AS, PERSON_EMAIL, personRef } from "@/lib/site-identity";

export const revalidate = 3600;

const TITLE = "Nguyễn Đức Quảng (Quảng UpBase) là ai? Tiểu sử, sự nghiệp";
const DESC =
  "Tiểu sử Nguyễn Đức Quảng (Đức Quảng, Quảng UpBase, Kai): Digital Marketing Manager tại UpBase Vietnam, 8 năm làm thương mại điện tử từ tự bán hàng trên Shopee đến quản lý đội performance marketing 8-10 tỷ/tháng.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: "/ve-toi" },
  openGraph: {
    type: "profile",
    title: TITLE,
    description: DESC,
    url: `${SITE_URL}/ve-toi`,
    images: [{ url: `${SITE_URL}/kai-photo.webp`, width: 600, height: 750, alt: PERSON_NAME }],
  },
};

const INFOBOX: [string, React.ReactNode][] = [
  ["Tên đầy đủ", "Nguyễn Đức Quảng"],
  ["Tên khác", "Đức Quảng, Quảng UpBase, Kai"],
  ["Quốc tịch", "Việt Nam"],
  ["Nơi làm việc", "Hà Nội"],
  ["Nghề nghiệp", "Digital Marketing Manager, người đào tạo Ecommerce"],
  ["Tổ chức", <a key="u" href="https://upbase.vn" target="_blank" rel="noopener" className="underline underline-offset-2">UpBase Vietnam</a>],
  ["Lĩnh vực", "Thương mại điện tử, Performance Marketing, TikTok Shop, Shopee"],
  ["Năm hoạt động", "2018 - nay"],
  ["Giải thưởng", "TikTok Ad Awards 2024, Best Commerce Campaign (Gold)"],
  ["Website", "nguyenducquang.website"],
];

const TIMELINE: { year: string; title: string; org: string; desc: string }[] = [
  { year: "2018", title: "Bắt đầu kinh doanh trên Shopee", org: "Tự kinh doanh", desc: "Tự mở gian hàng Shopee bán sản phẩm mắt nguồn cảm ứng, học vận hành sàn từ con số 0." },
  { year: "2019", title: "Gian hàng đầu tiên đạt 100 triệu/tháng", org: "Kenno Việt Nam", desc: "Mở rộng sang ổ cắm và dây đui đèn trang trí theo xu hướng sàn, đạt doanh thu 100 triệu đồng mỗi tháng." },
  { year: "2020", title: "Shop cá nhân 300 triệu/tháng", org: "Qled.Decor", desc: "Kinh doanh đèn trang trí cao cấp, mở rộng kênh bán sang Facebook." },
  { year: "2021", title: "Thử nghiệm mô hình dropshipping", org: "CHAANG Việt Nam", desc: "Vận hành thương hiệu quần áo trẻ em theo mô hình dropshipping trên Shopee, đạt 200 triệu/tháng nhưng không có lãi nên dừng lại." },
  { year: "2022", title: "Ecommerce Junior", org: "Bigmi / Xiaomi Vietnam", desc: "Vận hành sàn thương mại điện tử, triển khai chiến dịch cho ngành hàng gia dụng." },
  { year: "2023", title: "Ecommerce Executive", org: "The Bad God", desc: "Vận hành TikTok Shop và Shopee cho thương hiệu thời trang: booking KOC/KOL, content performance, media buying." },
  { year: "2024", title: "Ecommerce Executive", org: "UpBase Vietnam", desc: "Triển khai TikTok Ads cho 18 gian hàng với GMV khoảng 7 tỷ đồng/tháng; lập kế hoạch IMC cho 3 thương hiệu (khoảng 500 triệu/chiến dịch, ROI 6). Nhân viên xuất sắc 2024." },
  { year: "2025 - nay", title: "Digital Marketing Manager", org: "UpBase Vietnam", desc: "Xây dựng đội performance hơn 10 nhân sự trong 5 tháng, quản lý ngân sách 8-10 tỷ đồng/tháng cho hơn 60 dự án trên TikTok, Shopee, Meta, Website, O2O; mở rộng kênh sang Philippines." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Nguyễn Đức Quảng là ai?",
    a: "Nguyễn Đức Quảng (còn gọi là Đức Quảng, Quảng UpBase hoặc Kai) là Digital Marketing Manager tại UpBase Vietnam, làm thương mại điện tử từ năm 2018. Anh quản lý đội performance marketing phụ trách hơn 60 dự án trên TikTok Shop, Shopee, Meta và Google.",
  },
  {
    q: "Vì sao được gọi là Quảng UpBase?",
    a: "Đây là cách gọi trong ngành để phân biệt, vì Quảng làm việc tại UpBase Vietnam (đơn vị vận hành thương mại điện tử cho các thương hiệu) từ năm 2024, hiện ở vị trí Digital Marketing Manager.",
  },
  {
    q: "Nguyễn Đức Quảng dạy những khoá học nào?",
    a: "Quảng mở lớp offline Foundation Ecommerce tại Hà Nội (nhóm nhỏ, học viên làm plan và P&L cho một thương hiệu thật) và đang xây các khoá online về vận hành sàn, quảng cáo TikTok, Shopee.",
  },
  {
    q: "Liên hệ Nguyễn Đức Quảng bằng cách nào?",
    a: `Qua email ${PERSON_EMAIL}, LinkedIn hoặc form liên hệ trên website nguyenducquang.website.`,
  },
];

const PROJECTS: { href: string; title: string; desc: string; icon: IconName }[] = [
  { href: "/ecom-foundation", title: "Foundation Ecommerce", desc: "Lớp offline nhóm nhỏ tại Hà Nội cho người mới vào nghề.", icon: "graduation-cap" },
  { href: "/tools", title: "Công cụ miễn phí", desc: "Tính phí sàn, ROAS, P&L, thuế TNCN cho người bán hàng và marketer.", icon: "tool" },
  { href: "/blog", title: "Blog thực chiến", desc: "Hơn 100 bài về TikTok Shop, Shopee, performance marketing và nghề marketing.", icon: "book-open" },
  { href: "/luong", title: "Dữ liệu lương marketing", desc: "Mức lương tham khảo các vị trí marketing, ecommerce tại Việt Nam.", icon: "coins" },
];

const profileLd = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "@id": `${SITE_URL}/ve-toi#page`,
  url: `${SITE_URL}/ve-toi`,
  name: TITLE,
  description: DESC,
  inLanguage: "vi-VN",
  mainEntity: personRef,
  about: personRef,
  dateModified: "2026-12-05",
};

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
    { "@type": "ListItem", position: 2, name: "Về tôi", item: `${SITE_URL}/ve-toi` },
  ],
};

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(profileLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <Navbar />
      <main className="relative">
        <article className="max-w-[1100px] mx-auto px-6 md:px-10 pt-32 pb-24" itemScope itemType="https://schema.org/Person" itemID={PERSON_ID}>
          <nav aria-label="breadcrumb" className="text-[0.8rem] mb-6" style={{ color: "var(--st-50)" }}>
            <Link href="/" className="hover:underline">Trang chủ</Link> <span aria-hidden>/</span> <span>Về tôi</span>
          </nav>

          <header className="mb-10">
            <h1 className="t-h1 text-white mb-3" itemProp="name">Nguyễn Đức Quảng</h1>
            <p className="t-body-lg" style={{ color: "var(--st-72)" }}>
              Còn được biết đến là <strong className="text-white">Đức Quảng</strong>, <strong className="text-white">Quảng UpBase</strong> hoặc <strong className="text-white">Kai</strong>. <span itemProp="jobTitle">Digital Marketing Manager</span> tại UpBase Vietnam.
            </p>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-10 items-start">
            {/* Nội dung chính */}
            <div className="flex flex-col gap-12 min-w-0 order-2 lg:order-1">
              <section>
                <h2 className="t-h3 text-white mb-4">Tóm tắt</h2>
                <div className="flex flex-col gap-4 t-body" itemProp="description">
                  <p>
                    <strong className="text-white">Nguyễn Đức Quảng</strong> là người làm thương mại điện tử và digital marketing tại Hà Nội. Anh bắt đầu từ năm 2018 bằng việc tự mở gian hàng trên Shopee, qua nhiều mô hình kinh doanh cá nhân trước khi làm việc cho các thương hiệu như Bigmi / Xiaomi Vietnam, The Bad God và UpBase Vietnam.
                  </p>
                  <p>
                    Tại UpBase, Quảng là Digital Marketing Manager: xây dựng đội performance marketing hơn 10 người, quản lý ngân sách quảng cáo 8-10 tỷ đồng mỗi tháng cho hơn 60 dự án trên TikTok Shop, Shopee, Meta, Google, đồng thời mở rộng kênh bán sang Philippines. Trong ngành, anh thường được gọi là &quot;Quảng UpBase&quot;.
                  </p>
                  <p>
                    Song song công việc, Quảng viết blog chia sẻ kinh nghiệm thực chiến, làm các công cụ miễn phí cho người bán hàng và mở lớp đào tạo Ecommerce cho sinh viên, marketer trẻ.
                  </p>
                </div>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-6">Sự nghiệp</h2>
                <ol className="relative border-l pl-6 flex flex-col gap-7" style={{ borderColor: "var(--st-12)" }}>
                  {TIMELINE.map((t) => (
                    <li key={t.year + t.org} className="relative">
                      <span className="absolute -left-[31px] top-1.5 w-3 h-3 rounded-full" style={{ background: "var(--grad-primary)" }} />
                      <div className="text-[0.75rem] font-semibold uppercase tracking-[0.12em] mb-1" style={{ color: "#7da9ff" }}>{t.year}</div>
                      <h3 className="text-[1.02rem] font-semibold text-white">{t.title} <span style={{ color: "var(--st-55)" }}>· {t.org}</span></h3>
                      <p className="text-[0.92rem] leading-[1.7] mt-1" style={{ color: "var(--ink-mute)" }}>{t.desc}</p>
                    </li>
                  ))}
                </ol>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-4">Thành tựu</h2>
                <ul className="flex flex-col gap-3 t-body">
                  {[
                    "TikTok Ad Awards 2024: giải Vàng Best Commerce Campaign cho chiến dịch Super Brand Day của The Bad God (thành viên đội triển khai phía thương hiệu).",
                    "Top 1 TikTok Shop ngành thời trang trong 3 ngày Super Brand Day.",
                    "Nhân viên xuất sắc UpBase 2024 và giải nhất dự án tối ưu hoá vận hành.",
                    "Xây dựng đội performance hơn 10 người trong 5 tháng, quản lý ngân sách 8-10 tỷ đồng/tháng.",
                  ].map((a) => (
                    <li key={a} className="flex gap-3">
                      <span className="mt-1 flex-shrink-0" style={{ color: "#7da9ff" }}><Icon name="trophy" size={16} /></span>
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-4">Đào tạo và dự án cá nhân</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PROJECTS.map((p) => (
                    <Link key={p.href} href={p.href} className="glass p-5 flex gap-4 hover:-translate-y-0.5 transition-transform">
                      <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(20,110,245,0.12)", color: "#7da9ff" }}>
                        <Icon name={p.icon} size={18} />
                      </span>
                      <span>
                        <span className="block font-semibold text-white">{p.title}</span>
                        <span className="block text-[0.85rem] mt-1" style={{ color: "var(--ink-mute)" }}>{p.desc}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-4">Câu hỏi thường gặp</h2>
                <div className="flex flex-col gap-3">
                  {FAQ.map((f) => (
                    <details key={f.q} className="glass p-5 group">
                      <summary className="cursor-pointer font-semibold text-white list-none flex justify-between gap-4">
                        {f.q}
                        <span className="transition-transform group-open:rotate-45 flex-shrink-0" style={{ color: "var(--st-55)" }}><Icon name="plus" size={16} /></span>
                      </summary>
                      <p className="t-body mt-3">{f.a}</p>
                    </details>
                  ))}
                </div>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-4">Nguồn tham khảo</h2>
                <ul className="flex flex-col gap-2 t-body">
                  <li>
                    <a href="https://theinfluencer.vn/dem-trao-giai-tiktok-ad-awards-2024-vinh-danh-nhung-chien-dich-quang-cao-xuat-sac-cua-nam" target="_blank" rel="noopener" className="underline underline-offset-2">
                      Đêm trao giải TikTok Ad Awards 2024: vinh danh những chiến dịch quảng cáo xuất sắc của năm
                    </a>{" "}
                    <span style={{ color: "var(--st-55)" }}>- The Influencer, 05/2024 (chiến dịch Super Brand Day của The Bad God, giải Vàng Best Commerce Campaign)</span>
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="t-h3 text-white mb-4">Liên kết</h2>
                <ul className="flex flex-col gap-2 t-body">
                  {PERSON_SAME_AS.map((u) => (
                    <li key={u}><a href={u} target="_blank" rel="me noopener" itemProp="sameAs" className="underline underline-offset-2 break-all">{u.replace(/^https?:\/\/(www\.)?/, "")}</a></li>
                  ))}
                  <li><a href={`mailto:${PERSON_EMAIL}`} className="underline underline-offset-2">{PERSON_EMAIL}</a></li>
                </ul>
              </section>
            </div>

            {/* Hộp thông tin kiểu wiki */}
            <aside className="glass p-5 order-1 lg:order-2 lg:sticky lg:top-28">
              <Image src="/kai-photo.webp" alt="Nguyễn Đức Quảng (Quảng UpBase)" width={600} height={750} priority itemProp="image"
                className="w-full h-auto rounded-xl object-cover object-top mb-4" style={{ aspectRatio: "4/5" }} sizes="(max-width: 1024px) 90vw, 320px" />
              <div className="text-center font-semibold text-white mb-4">Nguyễn Đức Quảng</div>
              <dl className="text-[0.85rem] flex flex-col">
                {INFOBOX.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[100px_1fr] gap-3 py-2 border-t" style={{ borderColor: "var(--st-08)" }}>
                    <dt className="font-semibold" style={{ color: "var(--st-55)" }}>{k}</dt>
                    <dd className="text-white">{v}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}
