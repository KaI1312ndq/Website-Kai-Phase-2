"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import ContentField from "./ContentField";
import OutlineEditor from "./OutlineEditor";
import RunsEditor from "./RunsEditor";
import StudentsPanel from "./StudentsPanel";
import { api, Badge, Card, Field, Notice, SmallBtn } from "./ui";
import type { AdminCourseDetail } from "./types";
import type { Course, FaqItem } from "@/lib/courses/types";

type Tab = "info" | "outline" | "runs" | "students";

type Form = {
  title: string;
  slug: string;
  kind: "online" | "offline";
  status: "draft" | "published";
  subtitle: string;
  cover_url: string;
  price: string;
  sale_price: string;
  highlights: string;
  faq: FaqItem[];
  description_html: string;
  seo_title: string;
  seo_description: string;
  duration_text: string;
  level: string;
  landing_path: string;
  accent: string;
  sort: string;
};

function toForm(c: Course): Form {
  const m = c.meta || {};
  return {
    title: c.title,
    slug: c.slug,
    kind: c.kind,
    status: c.status,
    subtitle: c.subtitle || "",
    cover_url: c.cover_url || "",
    price: String(c.price ?? 0),
    sale_price: c.sale_price === null || c.sale_price === undefined ? "" : String(c.sale_price),
    highlights: (c.highlights || []).join("\n"),
    faq: Array.isArray(c.faq) ? c.faq : [],
    description_html: c.description_html || "",
    seo_title: c.seo_title || "",
    seo_description: c.seo_description || "",
    duration_text: String(m.duration_text || ""),
    level: String(m.level || ""),
    landing_path: String(m.landing_path || ""),
    accent: String(m.accent || ""),
    sort: String(c.sort ?? 0),
  };
}

export default function CourseEditor({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<AdminCourseDetail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [tab, setTab] = useState<Tab>("info");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (resetForm = false) => {
    try {
      const d = await api<AdminCourseDetail>(`/api/admin/courses/${id}`);
      setData(d);
      if (resetForm) setForm(toForm(d.course));
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không tải được khoá" });
    }
  }, [id]);
  useEffect(() => { load(true); }, [load]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(extra?: Partial<Form>) {
    if (!form) return;
    const f = { ...form, ...extra };
    setSaving(true);
    setMsg(null);
    try {
      const d = await api<{ course: Course }>(`/api/admin/courses/${id}`, {
        method: "PATCH",
        json: {
          title: f.title,
          slug: f.slug,
          kind: f.kind,
          status: f.status,
          subtitle: f.subtitle,
          cover_url: f.cover_url,
          price: f.price,
          sale_price: f.sale_price,
          highlights: f.highlights,
          faq: f.faq,
          description_html: f.description_html,
          seo_title: f.seo_title,
          seo_description: f.seo_description,
          sort: f.sort,
          meta: { duration_text: f.duration_text, level: f.level, landing_path: f.landing_path, accent: f.accent },
        },
      });
      setForm(toForm(d.course));
      setData((cur) => (cur ? { ...cur, course: d.course } : cur));
      setMsg({ kind: "ok", text: "Đã lưu. Trang công khai cập nhật trong vài giây." });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không lưu được" });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm("Xoá hẳn khoá nháp này cùng toàn bộ chương, bài? Không hoàn tác được.")) return;
    try {
      await api(`/api/admin/courses/${id}`, { method: "DELETE" });
      router.push("/account/admin/courses");
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không xoá được" });
    }
  }

  if (!data || !form) {
    return msg ? <Notice kind="error">{msg.text}</Notice> : <div className="text-[0.88rem]" style={{ color: "var(--ink-mute)" }}>Đang tải...</div>;
  }

  const c = data.course;
  const publicHref = c.meta?.landing_path ? String(c.meta.landing_path) : `/courses/${c.slug}`;
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "info", label: "Thông tin" },
    { id: "outline", label: c.kind === "offline" ? "Giáo trình" : "Chương và bài học" },
    ...(c.kind === "offline" ? [{ id: "runs" as Tab, label: "Lớp khai giảng" }] : []),
    { id: "students", label: "Học viên" },
  ];

  return (
    <div className="space-y-6">
      <Link href="/account/admin/courses" className="inline-flex items-center gap-1.5 text-[0.82rem]" style={{ color: "var(--ink-mute)" }}>
        <Icon name="arrow-left" size={14} /> Tất cả khoá học
      </Link>
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <Badge tone={c.kind === "online" ? "blue" : "amber"}>{c.kind === "online" ? "Online" : "Offline"}</Badge>
            <Badge tone={c.status === "published" ? "green" : "gray"}>{c.status === "published" ? "Đang đăng" : "Nháp"}</Badge>
          </div>
          <h1 className="t-h2 text-white leading-tight">{c.title}</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a href={publicHref} target="_blank" rel="noopener noreferrer" className="btn btn-ghost text-[0.85rem]"><Icon name="external-link" size={15} /> Xem trang</a>
          {c.status === "draft" ? (
            <button type="button" disabled={saving} onClick={() => save({ status: "published" })} className="btn btn-primary text-[0.85rem] disabled:opacity-60"><Icon name="eye" size={15} /> Đăng khoá</button>
          ) : (
            <button type="button" disabled={saving} onClick={() => save({ status: "draft" })} className="btn btn-ghost text-[0.85rem] disabled:opacity-60"><Icon name="eye-off" size={15} /> Chuyển về nháp</button>
          )}
        </div>
      </header>

      <div className="flex gap-1 border-b overflow-x-auto" style={{ borderColor: "var(--st-08)" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="px-4 py-2.5 text-[0.88rem] font-semibold border-b-2 whitespace-nowrap"
            style={{ color: tab === t.id ? "#ffffff" : "var(--ink-mute)", borderColor: tab === t.id ? "#7da9ff" : "transparent" }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      {tab === "info" && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-5">
          <Card title="Cơ bản">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Tên khoá" className="md:col-span-2">
                <input className="input-dark w-full" value={form.title} onChange={(e) => set("title", e.target.value)} required />
              </Field>
              <Field label="Slug (URL)" hint={`Trang: /courses/${form.slug || "..."}`}>
                <input className="input-dark w-full" value={form.slug} onChange={(e) => set("slug", e.target.value)} required />
              </Field>
              <Field label="Loại">
                <select className="input-dark w-full" value={form.kind} onChange={(e) => set("kind", e.target.value as Form["kind"])}>
                  <option value="online">Online (video, mua qua QR)</option>
                  <option value="offline">Offline (lớp học, đăng ký form)</option>
                </select>
              </Field>
              <Field label="Mô tả ngắn" className="md:col-span-2">
                <input className="input-dark w-full" value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="1 câu nói rõ học xong làm được gì" />
              </Field>
              <Field label="Ảnh bìa (URL)" hint="Tỉ lệ 16:9, để trống nếu chưa có">
                <input className="input-dark w-full" value={form.cover_url} onChange={(e) => set("cover_url", e.target.value)} placeholder="https://..." />
              </Field>
              <Field label="Thứ tự hiển thị" hint="Số nhỏ đứng trước">
                <input className="input-dark w-full" inputMode="numeric" value={form.sort} onChange={(e) => set("sort", e.target.value)} />
              </Field>
            </div>
          </Card>

          <Card title="Học phí">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Giá gốc (VNĐ)" hint="0 = miễn phí">
                <input className="input-dark w-full" inputMode="numeric" value={form.price} onChange={(e) => set("price", e.target.value)} />
              </Field>
              <Field label="Giá sau giảm (VNĐ)" hint="Để trống nếu không giảm">
                <input className="input-dark w-full" inputMode="numeric" value={form.sale_price} onChange={(e) => set("sale_price", e.target.value)} />
              </Field>
            </div>
            {c.kind === "offline" && (
              <p className="mt-3 text-[0.78rem]" style={{ color: "var(--ink-mute)" }}>Lớp offline có thể đặt học phí riêng cho từng lớp ở tab Lớp khai giảng.</p>
            )}
          </Card>

          <Card title="Nội dung trang khoá">
            <div className="space-y-4">
              <Field label="Bạn sẽ học được gì" hint="Mỗi dòng 1 ý">
                <textarea className="input-dark w-full" rows={5} value={form.highlights} onChange={(e) => set("highlights", e.target.value)} />
              </Field>
              <ContentField label="Giới thiệu chi tiết" value={form.description_html} onChange={(v) => set("description_html", v)} rows={12} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Thời lượng (hiển thị)" hint="Ví dụ: 6 tuần · 12 buổi">
                  <input className="input-dark w-full" value={form.duration_text} onChange={(e) => set("duration_text", e.target.value)} />
                </Field>
                <Field label="Trình độ">
                  <input className="input-dark w-full" value={form.level} onChange={(e) => set("level", e.target.value)} placeholder="Người mới bắt đầu" />
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Câu hỏi thường gặp" actions={<SmallBtn onClick={() => set("faq", [...form.faq, { q: "", a: "" }])}><Icon name="plus" size={13} /> Thêm câu hỏi</SmallBtn>}>
            {form.faq.length === 0 ? (
              <p className="text-[0.84rem]" style={{ color: "var(--ink-mute)" }}>Chưa có câu hỏi.</p>
            ) : (
              <div className="space-y-3">
                {form.faq.map((f, i) => (
                  <div key={i} className="rounded-xl p-3 space-y-2" style={{ background: "var(--st-03)", border: "1px solid var(--st-08)" }}>
                    <div className="flex gap-2">
                      <input className="input-dark w-full" value={f.q} placeholder="Câu hỏi" onChange={(e) => set("faq", form.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} />
                      <SmallBtn title="Lên" disabled={i === 0} onClick={() => { const a = [...form.faq]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set("faq", a); }}><Icon name="chevron-up" size={14} /></SmallBtn>
                      <SmallBtn title="Xuống" disabled={i === form.faq.length - 1} onClick={() => { const a = [...form.faq]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; set("faq", a); }}><Icon name="chevron-down" size={14} /></SmallBtn>
                      <SmallBtn title="Xoá" tone="danger" onClick={() => set("faq", form.faq.filter((_, j) => j !== i))}><Icon name="trash" size={14} /></SmallBtn>
                    </div>
                    <textarea className="input-dark w-full" rows={2} value={f.a} placeholder="Trả lời" onChange={(e) => set("faq", form.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="SEO và hiển thị">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Tiêu đề SEO" hint={`Để trống dùng tên khoá · ${form.seo_title.length}/60 ký tự`}>
                <input className="input-dark w-full" value={form.seo_title} onChange={(e) => set("seo_title", e.target.value)} maxLength={70} />
              </Field>
              <Field label="Màu nhấn" hint="Mã hex, ví dụ #146ef5">
                <input className="input-dark w-full" value={form.accent} onChange={(e) => set("accent", e.target.value)} placeholder="#146ef5" />
              </Field>
              <Field label="Mô tả SEO" className="md:col-span-2" hint={`${form.seo_description.length}/160 ký tự`}>
                <textarea className="input-dark w-full" rows={2} value={form.seo_description} onChange={(e) => set("seo_description", e.target.value)} maxLength={300} />
              </Field>
              <Field label="Trang landing riêng" className="md:col-span-2" hint="Chỉ điền khi khoá có trang thiết kế riêng, ví dụ /ecom-foundation. Để trống dùng /courses/slug.">
                <input className="input-dark w-full" value={form.landing_path} onChange={(e) => set("landing_path", e.target.value)} placeholder="/ecom-foundation" />
              </Field>
            </div>
          </Card>

          <div className="flex items-center justify-between gap-3 flex-wrap sticky bottom-4 z-10 rounded-xl p-3" style={{ background: "var(--bg-elev-1)", border: "1px solid var(--line)" }}>
            <button type="button" onClick={remove} className="text-[0.8rem] font-semibold inline-flex items-center gap-1 min-h-[36px] disabled:opacity-40 disabled:cursor-not-allowed" style={{ color: "#ff8a9b" }} disabled={c.status !== "draft"} title={c.status !== "draft" ? "Chuyển về nháp trước khi xoá" : undefined}>
              <Icon name="trash" size={14} /> Xoá khoá
            </button>
            <div className="flex items-center gap-2 flex-wrap">
              {msg && !saving && (
                <span className="text-[0.8rem]" role="status" style={{ color: msg.kind === "ok" ? "#5fffaa" : "#ff8a9b" }}>
                  {msg.kind === "ok" ? "Đã lưu" : "Chưa lưu được, xem thông báo phía trên"}
                </span>
              )}
              <button type="button" className="btn btn-ghost text-[0.85rem]" disabled={saving} onClick={() => { setForm(toForm(c)); setMsg(null); }}>Huỷ thay đổi</button>
              <button type="submit" disabled={saving} className="btn btn-primary text-[0.85rem] disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu thông tin"}</button>
            </div>
          </div>
        </form>
      )}

      {tab === "outline" && <OutlineEditor courseId={id} sections={data.sections} assets={data.assets} reload={() => load(false)} />}
      {tab === "runs" && c.kind === "offline" && <RunsEditor courseId={id} runs={data.runs} reload={() => load(false)} />}
      {tab === "students" && <StudentsPanel courseId={id} />}
    </div>
  );
}
