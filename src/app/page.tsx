import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import { SITE_URL } from "@/lib/site-identity";
import { getCaseStudies, getTestimonials, getTimeline, getBrands } from "@/lib/queries";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Nguyễn Đức Quảng (Quảng UpBase) - Ecom Growth & Digital Marketing" },
  // URL tuyệt đối: Next 15 đổi canonical tương đối "/" thành "/index".
  alternates: { canonical: `${SITE_URL}/` },
}

export default async function Page() {
  const [cmsCaseStudies, cmsTestimonials, cmsTimeline, cmsBrands] = await Promise.all([
    getCaseStudies().catch(() => []),
    getTestimonials().catch(() => []),
    getTimeline().catch(() => []),
    getBrands().catch(() => []),
  ]);

  return (
    <HomeClient
      cmsCaseStudies={cmsCaseStudies}
      cmsTestimonials={cmsTestimonials}
      cmsTimeline={cmsTimeline}
      cmsBrands={cmsBrands}
    />
  );
}
