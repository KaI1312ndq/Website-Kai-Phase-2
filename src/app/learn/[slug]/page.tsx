import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import { getLearnContext, pickResumeLesson } from "@/lib/courses/learn";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vào học", robots: { index: false, follow: false } };

/** /learn/[slug] -> mở bài đang học dở hoặc bài đầu tiên. */
export default async function LearnCourseIndex({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/learn/${slug}`)}`);
  const ctx = await getLearnContext(slug, userId);
  if (!ctx) notFound();
  if (!ctx.allowed) redirect(`/courses/${ctx.course.slug}#mua`);
  const lesson = pickResumeLesson(ctx);
  if (!lesson) redirect(`/courses/${ctx.course.slug}`);
  redirect(`/learn/${ctx.course.slug}/${lesson.slug}`);
}
