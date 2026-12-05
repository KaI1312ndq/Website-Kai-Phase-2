import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin";
import CourseEditor from "@/components/admin/courses/CourseEditor";

export const metadata: Metadata = { title: "Admin · Sửa khoá học", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCourseEditPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <CourseEditor id={id} />;
}
