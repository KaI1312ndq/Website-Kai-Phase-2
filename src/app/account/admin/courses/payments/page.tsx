import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin";
import PaymentsAdmin from "@/components/admin/courses/PaymentsAdmin";

export const metadata: Metadata = { title: "Admin · Thanh toán khoá học", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCoursePaymentsPage() {
  if (!(await isAdmin())) redirect("/");
  return <PaymentsAdmin />;
}
