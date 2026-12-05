import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin";
import CoursesAdmin from "@/components/admin/courses/CoursesAdmin";

export const metadata: Metadata = { title: "Admin · Khoá học", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCoursesPage() {
  if (!(await isAdmin())) redirect("/");
  return <CoursesAdmin />;
}
