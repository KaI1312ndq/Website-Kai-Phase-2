import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import { getCaseStudies, getTestimonials, getTimeline, getBrands } from "@/lib/queries";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Nguyễn Đức Quảng (Quảng UpBase) - Ecom Growth & Digital Marketing" },
  alternates: { canonical: "/" },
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
