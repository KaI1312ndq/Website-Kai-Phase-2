"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/components/icons/Icon";
import { api, Badge, fmtDateTime, Notice, SmallBtn, vnd } from "./ui";

type Row = {
  id: string;
  email: string | null;
  name: string | null;
  amount: number;
  method: "payos" | "bank";
  status: "pending" | "paid" | "cancelled" | "expired";
  order_code: number;
  bank_memo: string | null;
  paid_at: string | null;
  expires_at: string | null;
  confirmed_by: string | null;
  created_at: string;
  course: { title: string; slug: string } | null;
};

const STATUS: Record<Row["status"], { text: string; tone: "amber" | "green" | "gray" | "red" }> = {
  pending: { text: "Chờ thanh toán", tone: "amber" },
  paid: { text: "Đã thanh toán", tone: "green" },
  cancelled: { text: "Đã huỷ", tone: "gray" },
  expired: { text: "Hết hạn", tone: "red" },
};

const FILTERS = [
  { id: "pending", label: "Chờ thanh toán" },
  { id: "paid", label: "Đã thanh toán" },
  { id: "expired", label: "Hết hạn" },
  { id: "cancelled", label: "Đã huỷ" },
  { id: "all", label: "Tất cả" },
];

export default function PaymentsAdmin() {
  const [status, setStatus] = useState("pending");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (s: string, query: string) => {
    setRows(null);
    try {
      const d = await api<{ payments: Row[] }>(`/api/admin/courses/payments?status=${s}&q=${encodeURIComponent(query)}`);
      setRows(d.payments);
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không tải được" });
      setRows([]);
    }
  }, []);
  useEffect(() => { load(status, ""); }, [load, status]);

  async function act(r: Row, action: "confirm" | "cancel") {
    const text = action === "confirm"
      ? `Xác nhận đã nhận ${vnd(r.amount)} cho đơn #${r.order_code} (${r.email || "?"})? Học viên được mở khoá và nhận email.`
      : `Huỷ đơn #${r.order_code}?`;
    if (!confirm(text)) return;
    setBusyId(r.id);
    setMsg(null);
    try {
      await api(`/api/admin/courses/payments/${r.id}`, { method: "POST", json: { action } });
      setMsg({ kind: "ok", text: action === "confirm" ? `Đã xác nhận đơn #${r.order_code}, khoá đã mở cho học viên.` : `Đã huỷ đơn #${r.order_code}.` });
      load(status, q);
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Có lỗi" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Link href="/account/admin/courses" className="inline-flex items-center gap-1.5 text-[0.82rem]" style={{ color: "var(--ink-mute)" }}>
        <Icon name="arrow-left" size={14} /> Khoá học
      </Link>
      <header>
        <h1 className="t-h2 text-white mb-1">Thanh toán khoá học</h1>
        <p className="text-[0.85rem]" style={{ color: "var(--ink-mute)" }}>
          Đơn chuyển khoản: đối chiếu nội dung chuyển khoản (KAI + mã đơn) trên app ngân hàng rồi bấm Xác nhận. Đơn PayOS tự cập nhật.
        </p>
      </header>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1 flex-wrap">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setStatus(f.id)} className="px-3 py-1.5 rounded-md text-[0.82rem] font-semibold"
              style={{ background: status === f.id ? "rgba(20,110,245,0.18)" : "var(--st-04)", color: status === f.id ? "#7ee2ff" : "var(--st-70)", border: "1px solid var(--st-08)" }}>
              {f.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); load(status, q); }} className="flex gap-2 w-full sm:w-auto">
          <input className="input-dark flex-1 min-w-0 sm:w-[240px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email, tên hoặc mã đơn" />
          <button type="submit" className="btn btn-ghost text-[0.82rem]">Tìm</button>
        </form>
      </div>

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      {rows === null ? (
        <div className="text-[0.88rem]" style={{ color: "var(--ink-mute)" }}>Đang tải...</div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border px-6 py-12 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>Không có đơn nào.</div>
      ) : (
        <div className="rounded-xl border overflow-x-auto" style={{ borderColor: "var(--st-08)" }}>
          <table className="w-full text-[0.85rem]">
            <thead style={{ background: "var(--st-04)" }}>
              <tr>
                {["Mã đơn", "Khoá", "Người mua", "Số tiền", "Kênh", "Trạng thái", "Thời gian", ""].map((c) => (
                  <th key={c} className="text-left px-4 py-2.5 font-semibold text-[0.72rem] uppercase tracking-wider whitespace-nowrap" style={{ color: "var(--ink-mute)" }}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t align-top" style={{ borderColor: "var(--st-05)" }}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-semibold text-white tabular-nums">#{r.order_code}</div>
                    {r.bank_memo && <div className="text-[0.74rem] font-mono" style={{ color: "var(--ink-mute)" }}>{r.bank_memo}</div>}
                  </td>
                  <td className="px-4 py-3 text-white min-w-[160px]">{r.course?.title || "-"}</td>
                  <td className="px-4 py-3">
                    <div className="text-white">{r.email || "-"}</div>
                    {r.name && <div className="text-[0.75rem]" style={{ color: "var(--ink-mute)" }}>{r.name}</div>}
                  </td>
                  <td className="px-4 py-3 text-white whitespace-nowrap tabular-nums">{vnd(r.amount)}</td>
                  <td className="px-4 py-3"><Badge tone="gray">{r.method === "bank" ? "Chuyển khoản" : "PayOS"}</Badge></td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].text}</Badge>
                    {r.confirmed_by && <div className="text-[0.72rem] mt-1" style={{ color: "var(--ink-mute)" }}>{r.confirmed_by}</div>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[0.78rem]" style={{ color: "var(--ink-soft)" }}>
                    <div>Tạo {fmtDateTime(r.created_at)}</div>
                    {r.paid_at && <div style={{ color: "#5fffaa" }}>Trả {fmtDateTime(r.paid_at)}</div>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {r.status !== "paid" && (
                      <div className="flex gap-1.5 justify-end">
                        <SmallBtn tone="primary" disabled={busyId === r.id} onClick={() => act(r, "confirm")}><Icon name="check" size={13} /> {busyId === r.id ? "Đang xử lý..." : "Xác nhận"}</SmallBtn>
                        {r.status === "pending" && <SmallBtn tone="danger" disabled={busyId === r.id} onClick={() => act(r, "cancel")}>Huỷ</SmallBtn>}
                      </div>
                    )}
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
