"use client";

import { useState } from "react";
import { api, Badge, fmtDateTime } from "./ui";

export type AppRow = {
  id: string;
  course_slug: string;
  class_run_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  motivation: string | null;
  experience: string | null;
  status: string | null;
  meta: Record<string, unknown> | null;
  created_at: string;
};

const STATUS: Record<string, { text: string; tone: "amber" | "blue" | "green" | "gray" | "red" }> = {
  pending: { text: "Mới", tone: "amber" },
  contacted: { text: "Đã liên hệ", tone: "blue" },
  approved: { text: "Đã duyệt", tone: "blue" },
  enrolled: { text: "Đã đóng phí", tone: "green" },
  rejected: { text: "Từ chối", tone: "red" },
};

const STAGE: Record<string, string> = { student: "Sinh viên", fresher: "Mới đi làm", marketer: "Đang làm Marketing", other: "Khác" };
const SLOT: Record<string, string> = { morning: "Sáng 9h-11h", afternoon: "Chiều 14h-16h", evening: "Tối 19h-21h" };

export default function ApplicationRow({ row, courseTitle, runs }: {
  row: AppRow;
  courseTitle: string;
  runs: Array<{ id: string; name: string; status: string }>;
}) {
  const meta = row.meta || {};
  const [status, setStatus] = useState(row.status || "pending");
  const [runId, setRunId] = useState(row.class_run_id || "");
  const [note, setNote] = useState(String(meta.admin_note || ""));
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const [err, setErr] = useState("");

  async function save(patch: Record<string, unknown>) {
    setState("saving");
    setErr("");
    try {
      await api(`/api/admin/courses/applications/${row.id}`, { method: "PATCH", json: patch });
      setState("saved");
      setTimeout(() => setState(""), 1500);
    } catch (e) {
      setState("error");
      setErr(e instanceof Error ? e.message : "Không lưu được");
    }
  }

  const st = STATUS[status] || STATUS.pending;
  const stage = String(meta.stage || row.experience || "");
  const slot = String(meta.slot || "");

  return (
    <div className="rounded-xl p-4 md:p-5" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[1rem] font-semibold text-white">{row.name}</span>
            <Badge tone={st.tone}>{st.text}</Badge>
          </div>
          <div className="text-[0.82rem] mt-0.5" style={{ color: "var(--ink-soft)" }}>
            <a href={`mailto:${row.email}`} className="hover:underline">{row.email}</a>
            {row.phone && <> · <a href={`tel:${row.phone}`} className="hover:underline">{row.phone}</a></>}
          </div>
        </div>
        <div className="text-[0.76rem] text-right" style={{ color: "var(--ink-mute)" }}>
          <div>{courseTitle}{meta.run_name ? ` · ${String(meta.run_name)}` : ""}</div>
          <div>{fmtDateTime(row.created_at)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[0.82rem] mb-3" style={{ color: "var(--ink-soft)" }}>
        {stage && <div><span style={{ color: "var(--ink-mute)" }}>Hiện tại: </span>{STAGE[stage] || stage}</div>}
        {slot && <div><span style={{ color: "var(--ink-mute)" }}>Gọi meet: </span>{SLOT[slot] || slot}</div>}
        {meta.hasLaptop !== undefined && <div><span style={{ color: "var(--ink-mute)" }}>Laptop: </span>{meta.hasLaptop ? "Có" : "Chưa"}</div>}
      </div>
      {row.motivation && (
        <p className="text-[0.85rem] leading-[1.6] mb-3 whitespace-pre-line" style={{ color: "var(--ink-soft)" }}>{row.motivation}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[170px_170px_1fr] gap-2 items-start">
        <select className="input-dark" value={status} onChange={(e) => { setStatus(e.target.value); save({ status: e.target.value }); }} aria-label="Trạng thái">
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.text}</option>)}
        </select>
        <select className="input-dark" value={runId} onChange={(e) => { setRunId(e.target.value); save({ class_run_id: e.target.value || null }); }} aria-label="Lớp">
          <option value="">Chưa xếp lớp</option>
          {runs.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <input className="input-dark" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== String(meta.admin_note || "")) save({ admin_note: note }); }} placeholder="Ghi chú nội bộ (lưu khi rời ô)" />
      </div>
      {state === "saving" && <div className="mt-2 text-[0.75rem]" style={{ color: "var(--ink-mute)" }}>Đang lưu...</div>}
      {state === "saved" && <div className="mt-2 text-[0.75rem]" style={{ color: "#5fffaa" }}>Đã lưu</div>}
      {state === "error" && <div className="mt-2 text-[0.75rem]" style={{ color: "#ff8a9b" }}>{err}</div>}
    </div>
  );
}
