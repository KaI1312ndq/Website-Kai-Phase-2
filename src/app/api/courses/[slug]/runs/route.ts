import { NextRequest, NextResponse } from "next/server";
import { getActiveClassRuns, getCourseBySlug } from "@/lib/courses/db";

export const runtime = "nodejs";
export const revalidate = 300;

/** Các lớp offline đang mở / đủ chỗ của 1 khoá (public, dùng cho popup, widget nhỏ). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  try {
    const course = await getCourseBySlug(slug);
    if (!course) return NextResponse.json({ runs: [] }, { status: 404 });
    const runs = await getActiveClassRuns(course.id);
    return NextResponse.json({
      course: { slug: course.slug, title: course.title },
      runs: runs.map((r) => ({
        id: r.id, name: r.name, start_date: r.start_date, schedule_text: r.schedule_text, sessions: r.sessions, location: r.location,
        capacity_min: r.capacity_min, capacity_max: r.capacity_max, price: r.price, sale_price: r.sale_price, price_note: r.price_note, status: r.status,
      })),
    });
  } catch {
    return NextResponse.json({ runs: [] });
  }
}
