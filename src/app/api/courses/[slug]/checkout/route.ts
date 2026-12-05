import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getCourseBySlug, getActiveEnrollment } from "@/lib/courses/db";
import { createCourseCheckout, grantEnrollment } from "@/lib/courses/payments";
import { effectivePrice } from "@/lib/courses/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Mua khoá online (cần đăng nhập).
 * Trả về một trong:
 *  { enrolled: true, learnUrl }          đã có quyền học
 *  { mode: "payos", checkoutUrl, waitUrl } chuyển sang trang thanh toán PayOS
 *  { mode: "bank", waitUrl }              trang chờ hiển thị VietQR chuyển khoản
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Cần đăng nhập để mua khoá học", needLogin: true }, { status: 401 });

  try {
    const course = await getCourseBySlug(slug);
    if (!course) return NextResponse.json({ error: "Không tìm thấy khoá học" }, { status: 404 });
    if (course.kind !== "online") {
      return NextResponse.json({ error: "Lớp offline đăng ký qua form, không thanh toán online" }, { status: 400 });
    }

    const learnUrl = `/learn/${course.slug}`;
    const enr = await getActiveEnrollment(userId, course.id);
    if (enr) return NextResponse.json({ enrolled: true, learnUrl });

    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress || user?.emailAddresses?.[0]?.emailAddress || null;
    const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || user?.username || null;

    // Khoá miễn phí: cấp quyền ngay
    if (effectivePrice(course) <= 0) {
      await grantEnrollment({ userId, courseId: course.id, email, source: "free" });
      return NextResponse.json({ enrolled: true, learnUrl });
    }

    const result = await createCourseCheckout({ course, userId, email, name, origin: req.nextUrl.origin });
    const waitUrl = `/courses/${course.slug}/thanh-toan/${result.payment.order_code}`;
    if (result.mode === "payos") {
      return NextResponse.json({ mode: "payos", checkoutUrl: result.checkoutUrl, waitUrl, orderCode: result.payment.order_code });
    }
    return NextResponse.json({ mode: "bank", waitUrl, orderCode: result.payment.order_code });
  } catch (e) {
    console.error("[course-checkout]", e);
    return NextResponse.json({ error: "Không tạo được đơn thanh toán. Thử lại sau ít phút." }, { status: 500 });
  }
}
