import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getCourseBySlug } from "@/lib/courses/db";
import { canAccessCourse } from "@/lib/courses/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Trạng thái quyền học của người đang xem (landing gọi phía client để trang vẫn cache được). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const { userId } = await auth();
  const course = await getCourseBySlug(slug, true);
  if (!course) return NextResponse.json({ error: "Không tìm thấy khoá học" }, { status: 404 });
  if (!userId) return NextResponse.json({ signedIn: false, enrolled: false });
  const access = await canAccessCourse(userId, course.id);
  return NextResponse.json(
    { signedIn: true, enrolled: access.allowed, admin: access.admin, learnUrl: `/learn/${course.slug}` },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
