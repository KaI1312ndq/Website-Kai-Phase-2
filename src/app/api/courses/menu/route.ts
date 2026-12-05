import { NextResponse } from "next/server";
import { getActiveClassRunsFor, listPublishedCourses } from "@/lib/courses/db";
import { courseHref, effectivePrice, formatVnd } from "@/lib/courses/format";
import type { CourseMenuItem } from "@/lib/courses/types";

export const runtime = "nodejs";
export const revalidate = 300;

/** Submenu "Khoá học" cho Navbar: khoá đã published, chia Offline / Online. */
export async function GET() {
  try {
    const courses = await listPublishedCourses();
    const runs = await getActiveClassRunsFor(courses.filter((c) => c.kind === "offline").map((c) => c.id));
    const items: CourseMenuItem[] = courses.map((c) => {
      const parts: string[] = [];
      if (c.kind === "offline") {
        const run = (runs.get(c.id) || [])[0];
        if (c.meta?.duration_text) parts.push(String(c.meta.duration_text));
        if (run) parts.push(formatVnd(effectivePrice(run)));
        return {
          section: "Lớp offline",
          label: c.title,
          desc: parts.join(" · ") || c.subtitle || undefined,
          href: courseHref(c),
          badge: run ? (run.status === "open" ? "Đang mở" : "Đủ chỗ") : undefined,
        };
      }
      if (c.meta?.duration_text) parts.push(String(c.meta.duration_text));
      parts.push(effectivePrice(c) > 0 ? formatVnd(effectivePrice(c)) : "Miễn phí");
      return { section: "Khoá online", label: c.title, desc: parts.join(" · "), href: courseHref(c) };
    });
    // Offline trước, online sau (giữ thứ tự sort trong từng nhóm)
    items.sort((a, b) => (a.section === b.section ? 0 : a.section === "Lớp offline" ? -1 : 1));
    return NextResponse.json({ items });
  } catch (e) {
    return NextResponse.json({ items: null, error: e instanceof Error ? e.message : String(e) }, { status: 200 });
  }
}
