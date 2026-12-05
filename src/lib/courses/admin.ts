// Tiện ích cho API admin khoá học (server-only).
import "server-only";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { isAdmin } from "@/lib/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { courseHref } from "./format";
import type { Course } from "./types";

/** Email admin đang thao tác, hoặc null nếu không phải admin. */
export async function requireAdmin(): Promise<string | null> {
  if (!(await isAdmin())) return null;
  const u = await currentUser();
  return u?.primaryEmailAddress?.emailAddress || u?.emailAddresses?.[0]?.emailAddress || "admin";
}

export function forbidden() {
  return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
}

export function bad(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Làm mới cache các trang public liên quan tới khoá. */
export function revalidateCoursePages(course?: Pick<Course, "slug" | "meta"> | null) {
  try {
    revalidatePath("/courses");
    revalidatePath("/api/courses/menu");
    if (course) {
      revalidatePath(`/courses/${course.slug}`);
      const href = courseHref(course);
      if (href !== `/courses/${course.slug}`) revalidatePath(href);
      if (course.slug === "ecom-foundation") revalidatePath("/ecom-foundation", "layout");
    }
  } catch (e) {
    console.error("[revalidate]", e);
  }
}

export async function revalidateByCourseId(courseId: string) {
  const { data } = await getSupabaseAdmin().from("courses").select("slug, meta").eq("id", courseId).maybeSingle();
  revalidateCoursePages(data ? { slug: String(data.slug), meta: (data.meta || {}) as Course["meta"] } : null);
}

export async function courseIdOfSection(sectionId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin().from("course_sections").select("course_id").eq("id", sectionId).maybeSingle();
  return data ? String(data.course_id) : null;
}

export async function courseIdOfLesson(lessonId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin().from("lessons").select("section_id").eq("id", lessonId).maybeSingle();
  return data ? courseIdOfSection(String(data.section_id)) : null;
}

/** Tìm Clerk user id theo email: bảng users trước, rồi Clerk API. */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const e = email.trim().toLowerCase();
  const { data } = await getSupabaseAdmin().from("users").select("id").ilike("email", e).limit(1);
  if (data && data[0]) return String(data[0].id);
  try {
    const client = await clerkClient();
    const res = await client.users.getUserList({ emailAddress: [e], limit: 1 });
    return res.data[0]?.id || null;
  } catch (err) {
    console.error("[findUserIdByEmail]", err);
    return null;
  }
}

/** Thư mục nhận video upload, worker đọc từ đây. Mặc định ~/kai-web/video-inbox. */
export function videoInboxDir(): string {
  const raw = process.env.KAI_VIDEO_INBOX || "~/kai-web/video-inbox";
  return path.resolve(raw.startsWith("~") ? path.join(os.homedir(), raw.slice(1)) : raw);
}

/** Chỉ giữ các field cho phép từ body. */
export function pick<T extends Record<string, unknown>>(body: Record<string, unknown>, keys: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in body) out[k] = body[k];
  return out as Partial<T>;
}
