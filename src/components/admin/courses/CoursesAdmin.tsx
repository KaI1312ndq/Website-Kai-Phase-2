"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { api, Badge, Card, Field, Notice, vnd } from "./ui";

type Row = {
  id: string;
  slug: string;
  kind: "online" | "offline";
  title: string;
  subtitle: string | null;
  price: number;
  sale_price: number | null;
  status: "draft" | "published";
  students: number;
  updated_at: string;
};

export default function CoursesAdmin() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"online" | "offline">("online");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ courses: Row[] }>("/api/admin/courses");
      setRows(d.courses);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được danh sách");
      setRows([]);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const d = await api<{ id: string }>("/api/admin/courses", { method: "POST", json: { title, kind } });
      router.push(`/account/admin/courses/${d.id}`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không tạo được khoá");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="t-h2 text-white mb-1">Khoá học</h1>
          <p className="text-[0.85rem]" style={{ color: "var(--ink-mute)" }}>Khoá online (video, bán qua QR) và lớp offline (đăng ký qua form).</p>
        </div>
        <div className="flex gap-2">
          <Link href="/account/admin/courses/payments" className="btn btn-ghost text-[0.85rem]"><Icon name="credit-card" size={15} /> Thanh toán</Link>
          <Link href="/account/admin/courses/applications" className="btn btn-ghost text-[0.85rem]"><Icon name="clipboard-list" size={15} /> Đăng ký offline</Link>
        </div>
      </header>

      <Card title="Tạo khoá mới">
        <form onSubmit={create} className="grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-3 items-end">
          <Field label="Tên khoá">
            <input className="input-dark w-full" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: TikTok Ads từ số 0" required minLength={3} />
          </Field>
          <Field label="Loại">
            <select className="input-dark w-full" value={kind} onChange={(e) => setKind(e.target.value as "online" | "offline")}>
              <option value="online">Online (video)</option>
              <option value="offline">Offline (lớp học)</option>
            </select>
          </Field>
          <button type="submit" disabled={busy} className="btn btn-primary text-[0.88rem] disabled:opacity-60">
            <Icon name="plus" size={15} /> {busy ? "Đang tạo..." : "Tạo khoá"}
          </button>
        </form>
        <p className="mt-2 text-[0.76rem]" style={{ color: "var(--ink-mute)" }}>Khoá mới ở trạng thái Nháp, chưa hiện trên website cho tới khi bạn bật Đăng.</p>
      </Card>

      {err && <Notice kind="error">{err}</Notice>}

      {rows === null ? (
        <div className="text-[0.88rem]" style={{ color: "var(--ink-mute)" }}>Đang tải...</div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border px-6 py-12 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>Chưa có khoá nào.</div>
      ) : (
        <div className="rounded-xl border overflow-x-auto" style={{ borderColor: "var(--st-08)" }}>
          <table className="w-full text-[0.86rem]">
            <thead style={{ background: "var(--st-04)" }}>
              <tr>
                {["Khoá", "Loại", "Trạng thái", "Học phí", "Học viên", ""].map((c) => (
                  <th key={c} className="text-left px-4 py-3 font-semibold text-[0.72rem] uppercase tracking-wider whitespace-nowrap" style={{ color: "var(--ink-mute)" }}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t" style={{ borderColor: "var(--st-05)" }}>
                  <td className="px-4 py-3">
                    <Link href={`/account/admin/courses/${c.id}`} className="font-semibold text-white hover:underline">{c.title}</Link>
                    <div className="text-[0.75rem]" style={{ color: "var(--ink-mute)" }}>/{c.slug}</div>
                  </td>
                  <td className="px-4 py-3"><Badge tone={c.kind === "online" ? "blue" : "amber"}>{c.kind === "online" ? "Online" : "Offline"}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={c.status === "published" ? "green" : "gray"}>{c.status === "published" ? "Đang đăng" : "Nháp"}</Badge></td>
                  <td className="px-4 py-3 whitespace-nowrap text-white">
                    {c.sale_price !== null && c.sale_price < c.price ? (
                      <>{vnd(c.sale_price)} <span className="line-through text-[0.75rem]" style={{ color: "var(--ink-mute)" }}>{vnd(c.price)}</span></>
                    ) : vnd(c.price)}
                  </td>
                  <td className="px-4 py-3 text-white tabular-nums">{c.students}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Link href={`/account/admin/courses/${c.id}`} className="text-[0.8rem] font-semibold" style={{ color: "#7da9ff" }}>Sửa</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
