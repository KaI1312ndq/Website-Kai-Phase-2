"use client";

import { useState } from "react";
import Icon from "@/components/icons/Icon";
import { api, Badge, Card, Field, Notice, SmallBtn, vnd } from "./ui";
import type { ClassRun } from "@/lib/courses/types";

const STATUS: Record<string, { text: string; tone: "green" | "amber" | "gray" | "blue" }> = {
  open: { text: "Đang tuyển", tone: "green" },
  full: { text: "Đã đủ chỗ", tone: "amber" },
  closed: { text: "Đã đóng", tone: "gray" },
  done: { text: "Đã học xong", tone: "blue" },
};

type RunForm = {
  name: string;
  start_date: string;
  schedule_text: string;
  sessions: string;
  location: string;
  capacity_min: string;
  capacity_max: string;
  price: string;
  sale_price: string;
  price_note: string;
  status: string;
};

const EMPTY: RunForm = {
  name: "",
  start_date: "",
  schedule_text: "",
  sessions: "12",
  location: "",
  capacity_min: "5",
  capacity_max: "7",
  price: "",
  sale_price: "",
  price_note: "",
  status: "open",
};

function toForm(r: ClassRun): RunForm {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return {
    name: r.name,
    start_date: s(r.start_date),
    schedule_text: s(r.schedule_text),
    sessions: s(r.sessions),
    location: s(r.location),
    capacity_min: s(r.capacity_min),
    capacity_max: s(r.capacity_max),
    price: s(r.price),
    sale_price: s(r.sale_price),
    price_note: s(r.price_note),
    status: r.status,
  };
}

function RunFields({ f, set }: { f: RunForm; set: (k: keyof RunForm, v: string) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Field label="Tên lớp"><input className="input-dark w-full" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Khoá 2" required /></Field>
      <Field label="Ngày khai giảng" hint="Để trống nếu chưa chốt"><input type="date" className="input-dark w-full" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
      <Field label="Trạng thái">
        <select className="input-dark w-full" value={f.status} onChange={(e) => set("status", e.target.value)}>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.text}</option>)}
        </select>
      </Field>
      <Field label="Lịch học" className="md:col-span-2"><input className="input-dark w-full" value={f.schedule_text} onChange={(e) => set("schedule_text", e.target.value)} placeholder="2 buổi/tuần · 19h-22h" /></Field>
      <Field label="Số buổi"><input className="input-dark w-full" inputMode="numeric" value={f.sessions} onChange={(e) => set("sessions", e.target.value)} /></Field>
      <Field label="Địa điểm" className="md:col-span-3"><input className="input-dark w-full" value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="Thanh Xuân, Hà Nội" /></Field>
      <Field label="Sĩ số tối thiểu"><input className="input-dark w-full" inputMode="numeric" value={f.capacity_min} onChange={(e) => set("capacity_min", e.target.value)} /></Field>
      <Field label="Sĩ số tối đa"><input className="input-dark w-full" inputMode="numeric" value={f.capacity_max} onChange={(e) => set("capacity_max", e.target.value)} /></Field>
      <div />
      <Field label="Học phí gốc (VNĐ)"><input className="input-dark w-full" inputMode="numeric" value={f.price} onChange={(e) => set("price", e.target.value)} required /></Field>
      <Field label="Học phí sau giảm (VNĐ)" hint="Để trống nếu không giảm"><input className="input-dark w-full" inputMode="numeric" value={f.sale_price} onChange={(e) => set("sale_price", e.target.value)} /></Field>
      <Field label="Ghi chú học phí"><input className="input-dark w-full" value={f.price_note} onChange={(e) => set("price_note", e.target.value)} placeholder="Ưu đãi khoá đầu tiên" /></Field>
    </div>
  );
}

export default function RunsEditor({ courseId, runs, reload }: { courseId: string; runs: ClassRun[]; reload: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<RunForm>(EMPTY);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof RunForm, v: string) => setForm((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (editing) await api(`/api/admin/courses/runs/${editing}`, { method: "PATCH", json: form });
      else await api(`/api/admin/courses/${courseId}/runs`, { method: "POST", json: form });
      setMsg({ kind: "ok", text: "Đã lưu lớp" });
      setEditing(null);
      setCreating(false);
      reload();
    } catch (e2) {
      setMsg({ kind: "error", text: e2 instanceof Error ? e2.message : "Không lưu được" });
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: ClassRun) {
    if (!confirm(`Xoá lớp "${r.name}"?`)) return;
    try {
      await api(`/api/admin/courses/runs/${r.id}`, { method: "DELETE" });
      reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không xoá được" });
    }
  }

  const showForm = creating || editing !== null;

  return (
    <div className="space-y-5">
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      {runs.length === 0 && !showForm && (
        <div className="rounded-xl border px-6 py-10 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>Chưa có lớp nào.</div>
      )}

      {runs.map((r) => (
        <div key={r.id} className="rounded-2xl p-5 flex items-start justify-between gap-4 flex-wrap" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[1rem] font-semibold text-white">{r.name}</span>
              <Badge tone={STATUS[r.status]?.tone || "gray"}>{STATUS[r.status]?.text || r.status}</Badge>
            </div>
            <div className="text-[0.82rem] space-y-0.5" style={{ color: "var(--ink-mute)" }}>
              <div>Khai giảng: {r.start_date || "chưa chốt"} · {r.sessions || "?"} buổi · {r.capacity_min || "?"}-{r.capacity_max || "?"} học viên</div>
              {r.schedule_text && <div>{r.schedule_text}</div>}
              <div>Học phí: {r.sale_price !== null && r.sale_price < r.price ? `${vnd(r.sale_price)} (gốc ${vnd(r.price)})` : vnd(r.price)}</div>
            </div>
          </div>
          <div className="flex gap-2">
            <SmallBtn tone="primary" onClick={() => { setEditing(r.id); setCreating(false); setForm(toForm(r)); }}><Icon name="edit" size={13} /> Sửa</SmallBtn>
            <SmallBtn tone="danger" onClick={() => remove(r)}><Icon name="trash" size={13} /> Xoá</SmallBtn>
          </div>
        </div>
      ))}

      {showForm ? (
        <Card title={editing ? "Sửa lớp" : "Mở lớp mới"}>
          <form onSubmit={submit} className="space-y-4">
            <RunFields f={form} set={set} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost text-[0.85rem]" onClick={() => { setEditing(null); setCreating(false); }}>Huỷ</button>
              <button type="submit" disabled={busy} className="btn btn-primary text-[0.85rem] disabled:opacity-60">{busy ? "Đang lưu..." : "Lưu lớp"}</button>
            </div>
          </form>
        </Card>
      ) : (
        <button type="button" className="btn btn-primary text-[0.85rem]" onClick={() => { setCreating(true); setEditing(null); setForm({ ...EMPTY, name: `Khoá ${runs.length + 1}` }); }}>
          <Icon name="plus" size={15} /> Mở lớp mới
        </button>
      )}
      <p className="text-[0.78rem]" style={{ color: "var(--ink-mute)" }}>
        Lớp Đang tuyển và Đã đủ chỗ hiện trên trang khoá và trong form đăng ký. Ngày khai giảng đã qua tự ẩn khỏi trang công khai.
      </p>
    </div>
  );
}
