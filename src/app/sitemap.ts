import type { MetadataRoute } from "next";
import { getPosts, getCaseStudies } from "@/lib/queries";
import { QUIZZES, QUIZ_CATEGORIES, getQuizArchetypes, getQuizzesByCategory } from "@/lib/quiz/compute";
import { PILLARS } from "@/lib/pillars/config";
import { isPillarSlug } from "@/lib/blog/metadata";
import { getAllSalaryRoles } from "@/lib/salary-data";
import { listPublishedCourses } from "@/lib/courses/db";

// Force ISR with hourly refresh - keeps sitemap fast and reliable for crawlers
export const revalidate = 3600;
export const dynamic = "force-static";

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website").replace(/\/$/, "");

async function safeFetch<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await Promise.race([
      fn(),
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
    ]);
  } catch {
    return fallback;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await safeFetch(() => getPosts(500), [] as any[]);
  const caseStudies = await safeFetch(() => getCaseStudies(), [] as any[]);
  const salaryRoles = getAllSalaryRoles();
  const courses = await safeFetch(() => listPublishedCourses(), [] as Awaited<ReturnType<typeof listPublishedCourses>>);
  // Khoá có landing_path riêng (vd /ecom-foundation) đã có URL ở dưới, không đưa trang redirect vào sitemap.
  const courseUrls = courses
    .filter((c) => !(typeof c.meta?.landing_path === "string" && c.meta.landing_path && c.meta.landing_path !== `/courses/${c.slug}`))
    .map((c) => ({
      url: `${baseUrl}/courses/${c.slug}`,
      lastModified: new Date(c.updated_at || Date.now()),
      changeFrequency: "weekly" as const,
      priority: 0.9,
    }));

  const postUrls = (posts || []).map((p: any) => {
    const slug = p.slug.current as string;
    const pillar = isPillarSlug(slug);
    return {
      url: `${baseUrl}/blog/${slug}`,
      lastModified: new Date(p._updatedAt || p.publishedAt || Date.now()),
      changeFrequency: (pillar ? "weekly" : "monthly") as "weekly" | "monthly",
      priority: pillar ? 0.9 : 0.6,
    };
  });

  const caseStudyUrls = (caseStudies || [])
    .filter((cs: any) => cs?.slug?.current)
    .map((cs: any) => ({
      url: `${baseUrl}/case-study/${cs.slug.current}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    }));

  return [
    { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/ve-toi`, lastModified: new Date("2026-12-05"), changeFrequency: "monthly", priority: 0.95 },
    { url: `${baseUrl}/ecom-foundation`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/courses`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.92 },
    { url: `${baseUrl}/resources`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.88 },
    // cv-builder hidden from nav, kept indexable but lower priority
    { url: `${baseUrl}/tools/cv-builder`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/tools/tinh-phi-san`, lastModified: new Date("2026-05-29"), changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/tools/tach-nen-anh`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.92 },
    { url: `${baseUrl}/tools/roas-calculator`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.88 },
    { url: `${baseUrl}/tools/pnl-ecom`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.88 },
    { url: `${baseUrl}/tools/tinh-thue-tncn`, lastModified: new Date("2026-01-01"), changeFrequency: "monthly", priority: 0.93 },
    { url: `${baseUrl}/tools`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/blog`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/quiz`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.82 },
    { url: `${baseUrl}/shop`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.85 },
    // Pillar hub pages (high SEO priority - backbone of cluster strategy)
    ...PILLARS.map((p) => ({
      url: `${baseUrl}/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.92,
    })),
    ...QUIZZES.map((q) => ({
      url: `${baseUrl}/quiz/${q.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.78,
    })),
    // Quiz category landing pages - hub SEO priority cao
    ...QUIZ_CATEGORIES.filter((c) => getQuizzesByCategory(c.slug).length > 0).map((c) => ({
      url: `${baseUrl}/quiz/category/${c.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    // Each archetype result page is its own SEO landing
    ...QUIZZES.flatMap((q) =>
      getQuizArchetypes(q.slug).map((a) => ({
        url: `${baseUrl}/quiz/${q.slug}/result/${a.id}`,
        lastModified: new Date(),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      }))
    ),
    // Salary programmatic SEO pages
    { url: `${baseUrl}/luong`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.85 },
    ...salaryRoles.map((r) => ({
      url: `${baseUrl}/luong/${r.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.72,
    })),
    ...courseUrls,
    ...caseStudyUrls,
    ...postUrls,
  ];
}
