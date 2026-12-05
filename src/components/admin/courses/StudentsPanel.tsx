"use client";

import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/icons/Icon";
import { api, Badge, Card, Field, fmtDateTime, Notice, SmallBtn } from "./ui";

type Enr = {
  id: string;
  user_id: string;
  email: string | null;
  source: string;
  payment_id: string | null;
  granted_at: string;
  expires_at: string | null;
  note: string | null;
};

const SOURCE: Record<string, string> = { purchase: "Mua", admin: "Admin cấp", free: "Miễn phí" };

export default function StudentsPanel({ courseId }: { courseId: string }) {
  const [rows, setRows] = useState<Enr[] | null>(null);
  const [email, setEmail] = useState("");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ enrollments: Enr[] }>(`/api/admin/courses/${courseId}/enrollments`);
      setRows(d.enrollments);
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không tải được" });
      setRows([]);
    }
  }, [courseId]);
  useEffect(() => { load(); }, [load]);

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/admin/courses/${courseId}/enrollments`, { method: "POST", json: { email, expires_at: expires, note } });
      setMsg({ kind: "ok", text: `Đã cấp quyền học cho ${email}` });
      setEmail(""); setExpires(""); setNote("");
      load();
    } catch (e2) {
      setMsg({ kind: "error", text: e2 instanceof Error ? e2.message : "Không cấp được" });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(r: Enr) {
    if (!confirm(`Thu hồi quyền học của ${r.email || r.user_id}?`)) return;
    try {
      await api(`/api/admin/courses/${courseId}/enrollments?enrollmentId=${r.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không thu hồi được" });
    }
  }

  const now = Date.now();

  return (
    <div className="space-y-5">
      <Card title="Cấp quyền học thủ công">
        <form onSubmit={grant} className="grid grid-cols-1 md:grid-cols-[1.4fr_160px_1fr_auto] gap-3 items-end">
          <Field label="Email tài khoản học viên"><input type="email" className="input-dark w-full" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="hocvien@gmail.com" /></Field>
          <Field label="Hết hạn (tuỳ chọn)"><input type="date" className="input-dark w-full" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field>
          <Field label="Ghi chú"><input className="input-dark w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Học viên offline khoá 1" /></Field>
          <button type="submit" disabled={busy} className="btn btn-primary text-[0.85rem] disabled:opacity-60"><Icon name="plus" size={15} /> {busy ? "Đang cấp..." : "Cấp quyền"}</button>
        </form>
        <p className="mt-2 text-[0.76rem]" style={{ color: "var(--ink-mute)" }}>Học viên cần đã đăng ký tài khoản trên website bằng email này.</p>
      </Card>

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      {rows === null ? (
        <div className="text-[0.88rem]" style={{ color: "var(--ink-mute)" }}>Đang tải...</div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border px-6 py-10 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>Chưa có học viên.</div>
      ) : (
        <div className="rounded-xl border overflow-x-auto" style={{ borderColor: "var(--st-08)" }}>
          <div className="px-4 py-2 text-[0.78rem]" style={{ color: "var(--ink-mute)", background: "var(--st-04)" }}>{rows.length} học viên</div>
          <table className="w-full text-[0.85rem]">
            <thead style={{ background: "var(--st-04)" }}>
              <tr>
                {["Email", "Nguồn", "Cấp lúc", "Hết hạn", "Ghi chú", ""].map((c) => (
                  <th key={c} className="text-left px-4 py-2.5 font-semibold text-[0.72rem] uppercase tracking-wider whitespace-nowrap" style={{ color: "var(--ink-mute)" }}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expired = r.expires_at && new Date(r.expires_at).getTime() < now;
                return (
                  <tr key={r.id} className="border-t" style={{ borderColor: "var(--st-05)" }}>
                    <td className="px-4 py-2.5 text-white">{r.email || <span style={{ color: "var(--ink-mute)" }}>{r.user_id}</span>}</td>
                    <td className="px-4 py-2.5"><Badge tone={r.source === "purchase" ? "green" : "blue"}>{SOURCE[r.source] || r.source}</Badge></td>
                    <td className="px-4 py-2.5 whitespace-nowrap" style={{ color: "var(--ink-soft)" }}>{fmtDateTime(r.granted_at)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap" style={{ color: expired ? "#ff8a9b" : "var(--ink-soft)" }}>{r.expires_at ? fmtDateTime(r.expires_at) : "Không giới hạn"}</td>
                    <td className="px-4 py-2.5 max-w-[240px] truncate" style={{ color: "var(--ink-mute)" }} title={r.note || ""}>{r.note || "-"}</td>
                    <td className="px-4 py-2.5 text-right"><SmallBtn tone="danger" onClick={() => revoke(r)}>Thu hồi</SmallBtn></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
