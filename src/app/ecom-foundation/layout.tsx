import type { Metadata } from "next";
import { getEcomFoundationData } from "@/lib/courses/ecom-foundation";
import { classRunCapacityText, formatVnd } from "@/lib/courses/format";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";
const PERSON_ID = "https://www.nguyenducquang.website/#person";

export const revalidate = 300;

function payPrice(d: { price: number; salePrice: number | null }): number {
  return d.salePrice !== null && d.salePrice < d.price ? d.salePrice : d.price;
}

export async function generateMetadata(): Promise<Metadata> {
  const d = await getEcomFoundationData();
  const price = formatVnd(payPrice(d));
  const cap = d.run ? classRunCapacityText(d.run) : "";
  const title = d.seoTitle || `${d.title} - Tư duy thật, Thực chiến thật`;
  const description =
    d.seoDescription ||
    `Khoá foundation về thương mại điện tử cho người mới và marketer trẻ. ${d.sessions.length} buổi · 100% offline Hà Nội. Học phí ${price}${cap ? ` · ${cap.toLowerCase()}` : ""}.`;
  const short = `Khoá học TMĐT cho người muốn làm thật. Học phí ${price}${cap ? ` - ${cap.toLowerCase()}` : ""}.`;
  return {
    title,
    description,
    alternates: { canonical: "/ecom-foundation" },
    openGraph: { type: "website", locale: "vi_VN", title, description: short, url: `${SITE_URL}/ecom-foundation` },
    twitter: { card: "summary_large_image", title, description: short },
  };
}

export default async function CourseLayout({ children }: { children: React.ReactNode }) {
  const d = await getEcomFoundationData();
  const run = d.run;
  const price = payPrice(d);
  const isOpen = run?.status === "open";
  const upcomingStart = run?.start_date && new Date(`${run.start_date}T00:00:00+07:00`).getTime() > Date.now() ? run.start_date : null;

  const offer = {
    "@type": "Offer",
    price: String(price),
    priceCurrency: "VND",
    availability: isOpen ? "https://schema.org/InStock" : run ? "https://schema.org/SoldOut" : "https://schema.org/PreOrder",
    url: `${SITE_URL}/ecom-foundation#apply`,
    category: "Paid",
  };

  const courseLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: d.title,
    description:
      "Khoá foundation về thương mại điện tử cho người mới và marketer trẻ. Học 100% offline tại Hà Nội. Tư duy thị trường, chiến lược sản phẩm, vận hành sàn, performance marketing, data & plan.",
    url: `${SITE_URL}/ecom-foundation`,
    inLanguage: "vi-VN",
    provider: { "@id": PERSON_ID },
    educationalLevel: "Beginner",
    audience: { "@type": "EducationalAudience", educationalRole: "student" },
    hasCourseInstance: run
      ? [
          {
            "@type": "CourseInstance",
            name: `${d.title} - ${run.name}`,
            courseMode: "Offline",
            ...(upcomingStart ? { startDate: upcomingStart } : {}),
            location: {
              "@type": "Place",
              name: run.location || "Khu Thanh Xuân, Hà Nội",
              address: { "@type": "PostalAddress", addressLocality: "Hà Nội", addressRegion: "Thanh Xuân", addressCountry: "VN" },
            },
            ...(run.capacity_max ? { maximumAttendeeCapacity: run.capacity_max } : {}),
            instructor: { "@id": PERSON_ID },
            offers: offer,
          },
        ]
      : undefined,
    syllabusSections: d.modules.map((m) => ({
      "@type": "Syllabus",
      name: `${m.name} (${d.sessions.filter((s) => s.moduleKey === m.key).length} buổi)`,
    })),
    offers: offer,
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Khoá học", item: `${SITE_URL}/courses` },
      { "@type": "ListItem", position: 3, name: d.title, item: `${SITE_URL}/ecom-foundation` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(courseLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {children}
    </>
  );
}
