import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import Icon from "@/components/icons/Icon";
import ApplicationRow, { type AppRow } from "@/components/admin/courses/ApplicationRow";

export const metadata: Metadata = { title: "Admin · Đăng ký lớp offline", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type SP = { course?: string; status?: string; q?: string };

export default async function AdminApplicationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isAdmin())) redirect("/");
  const sp = await searchParams;
  const sb = getSupabaseAdmin();

  let qb = sb
    .from("course_applications")
    .select("id, course_slug, class_run_id, name, email, phone, motivation, experience, status, meta, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (sp.course) qb = qb.eq("course_slug", sp.course);
  if (sp.status) qb = qb.eq("status", sp.status);
  if (sp.q && sp.q.trim()) {
    const q = sp.q.trim().replace(/[%,()]/g, "");
    qb = qb.or(`name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  }
  const [{ data: apps, error }, { data: courses }, { data: runs }] = await Promise.all([
    qb,
    sb.from("courses").select("slug, title").eq("kind", "offline").order("sort"),
    sb.from("class_runs").select("id, name, course_id, status").order("sort"),
  ]);
  const { data: courseIds } = await sb.from("courses").select("id, slug");
  const slugById = new Map((courseIds || []).map((c) => [String(c.id), String(c.slug)]));
  const runOptions = (runs || []).map((r) => ({ id: String(r.id), name: String(r.name), courseSlug: slugById.get(String(r.course_id)) || "", status: String(r.status) }));
  const titleBySlug = new Map((courses || []).map((c) => [String(c.slug), String(c.title)]));
  const rows = (apps || []) as AppRow[];

  const statuses = [
    { id: "", label: "Tất cả" },
    { id: "pending", label: "Mới" },
    { id: "contacted", label: "Đã liên hệ" },
    { id: "approved", label: "Đã duyệt" },
    { id: "enrolled", label: "Đã đóng phí" },
    { id: "rejected", label: "Từ chối" },
  ];

  return (
    <div className="space-y-6">
      <Link href="/account/admin/courses" className="inline-flex items-center gap-1.5 text-[0.82rem]" style={{ color: "var(--ink-mute)" }}>
        <Icon name="arrow-left" size={14} /> Khoá học
      </Link>
      <header>
        <h1 className="t-h2 text-white mb-1">Đăng ký lớp offline</h1>
        <p className="text-[0.85rem]" style={{ color: "var(--ink-mute)" }}>Đơn từ form đăng ký. Cập nhật trạng thái sau quick meet để theo dõi sĩ số từng lớp.</p>
      </header>

      <form action="/account/admin/courses/applications" className="flex flex-wrap gap-3 items-end rounded-xl p-4" style={{ background: "var(--st-03)", border: "1px solid var(--st-08)" }}>
        <label className="block">
          <span className="block text-[0.74rem] mb-1" style={{ color: "var(--ink-mute)" }}>Khoá</span>
          <select name="course" defaultValue={sp.course || ""} className="input-dark">
            <option value="">Tất cả</option>
            {(courses || []).map((c) => <option key={String(c.slug)} value={String(c.slug)}>{String(c.title)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-[0.74rem] mb-1" style={{ color: "var(--ink-mute)" }}>Trạng thái</span>
          <select name="status" defaultValue={sp.status || ""} className="input-dark">
            {statuses.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-[0.74rem] mb-1" style={{ color: "var(--ink-mute)" }}>Tìm</span>
          <input name="q" defaultValue={sp.q || ""} placeholder="Tên, email, SĐT" className="input-dark" />
        </label>
        <button type="submit" className="btn btn-ghost text-[0.82rem]">Lọc</button>
      </form>

      {error && <div className="text-[0.85rem]" style={{ color: "#ff8a9b" }}>{error.message}</div>}
      <div className="text-[0.78rem]" style={{ color: "var(--ink-mute)" }}>{rows.length} đơn</div>

      {rows.length === 0 ? (
        <div className="rounded-xl border px-6 py-12 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>Không có đơn khớp bộ lọc.</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <ApplicationRow
              key={r.id}
              row={r}
              courseTitle={titleBySlug.get(r.course_slug) || r.course_slug}
              runs={runOptions.filter((o) => o.courseSlug === r.course_slug)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
