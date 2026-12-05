import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendApplicationConfirmEmail, sendApplicationNoticeToKai } from "@/lib/courses/email";
import { courseHref } from "@/lib/courses/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";

const STAGE: Record<string, string> = {
  student: "Sinh viên",
  fresher: "Mới đi làm",
  marketer: "Đang làm Marketing",
  other: "Khác",
};
const SLOT: Record<string, string> = {
  morning: "Sáng (9h-11h)",
  afternoon: "Chiều (14h-16h)",
  evening: "Tối (19h-21h)",
};
const COMMIT: Record<string, string> = {
  yes: "Có",
  try: "Sẽ cố gắng",
  no: "Chưa cam kết",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function str(v: unknown, max = 500): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/**
 * Đăng ký lớp offline. Lưu course_applications (course_slug + class_run_id thật) rồi gửi email
 * xác nhận cho người đăng ký + email báo Kai qua Resend. Đã lưu DB thì luôn trả thành công
 * (email lỗi chỉ ghi log), chỉ báo lỗi khi không lưu được.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase();
  const phone = str(body.phone, 40);
  const stage = str(body.stage, 40);
  const goal = str(body.goal, 2000);
  const hasLaptop = str(body.hasLaptop, 10);
  const commit = str(body.commit, 10);
  const slot = str(body.slot, 20);
  const courseSlug = str(body.courseSlug, 80) || "ecom-foundation";
  const classRunId = str(body.classRunId, 40);

  if (!name || !email || !phone) return NextResponse.json({ error: "Vui lòng điền họ tên, email và số điện thoại" }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Email chưa đúng định dạng" }, { status: 400 });
  if (str(body.botcheck)) return NextResponse.json({ success: true }); // honeypot

  const sb = (() => {
    try {
      return getSupabaseAdmin();
    } catch {
      return null;
    }
  })();
  if (!sb) return NextResponse.json({ error: "Hệ thống đang bảo trì. Vui lòng nhắn Zalo 0868 464 658." }, { status: 503 });

  // Khoá + lớp
  const { data: course } = await sb.from("courses").select("id, slug, title, meta").eq("slug", courseSlug).maybeSingle();
  let run: { id: string; name: string; status: string } | null = null;
  if (course) {
    let q = sb.from("class_runs").select("id, name, status").eq("course_id", course.id);
    q = classRunId ? q.eq("id", classRunId) : q.in("status", ["open", "full"]).order("sort", { ascending: true }).limit(1);
    const { data: runs } = await q;
    run = (runs && runs[0]) || null;
  }

  let userId: string | null = null;
  try {
    userId = (await auth()).userId;
  } catch {
    userId = null;
  }

  const courseTitle = (course?.title as string) || "Khoá học offline";
  const { data: inserted, error: insErr } = await sb
    .from("course_applications")
    .insert({
      course_slug: (course?.slug as string) || courseSlug,
      class_run_id: run?.id || null,
      user_id: null, // users FK có thể chưa đồng bộ từ Clerk -> lưu clerk id trong meta
      name,
      email,
      phone,
      motivation: goal || null,
      experience: stage || null,
      meta: { stage, hasLaptop, commit, slot, clerk_user_id: userId, run_name: run?.name || null },
    })
    .select("id")
    .single();

  if (insErr || !inserted) {
    console.error("[course-apply] insert lỗi:", insErr);
    return NextResponse.json({ error: "Không lưu được đăng ký. Vui lòng thử lại hoặc nhắn Zalo 0868 464 658." }, { status: 500 });
  }

  const fields: Record<string, string> = {
    "Họ tên": name,
    Email: email,
    "Zalo / SĐT": phone,
    "Khoá / lớp": `${courseTitle}${run ? ` · ${run.name}` : ""}`,
    "Giai đoạn": STAGE[stage] || stage || "-",
    "Mục tiêu": goal || "-",
    "Laptop + Excel": hasLaptop === "yes" ? "Có" : hasLaptop === "no" ? "Chưa" : "-",
    "Cam kết tham dự": COMMIT[commit] || "-",
    "Slot quick meet": SLOT[slot] || slot || "-",
  };

  const landingUrl = SITE_URL + (course ? courseHref({ slug: course.slug as string, meta: (course.meta || {}) as Record<string, unknown> }) : "/courses");
  const [toKai, toUser] = await Promise.all([
    sendApplicationNoticeToKai({ courseTitle, runName: run?.name, fields, replyTo: email }),
    sendApplicationConfirmEmail({ to: email, name, courseTitle, runName: run?.name, landingUrl }),
  ]);
  if (!toKai.ok) console.error("[course-apply] email Kai lỗi:", toKai.error);
  if (!toUser.ok) console.error("[course-apply] email xác nhận lỗi:", toUser.error);

  return NextResponse.json({ success: true, id: inserted.id, emailSent: toUser.ok });
}
