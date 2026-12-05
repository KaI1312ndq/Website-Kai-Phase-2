"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/icons/Icon";

type Status = "pending" | "paid" | "cancelled" | "expired";
type Info = {
  orderCode: number;
  status: Status;
  method: "payos" | "bank";
  amount: number;
  expiresAt: string | null;
  checkoutUrl: string | null;
  bank: { qrUrl: string; bankName: string; accountNumber: string; accountName: string; memo: string; amount: number } | null;
  course: { slug: string; title: string } | null;
  learnUrl: string | null;
};

const vnd = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
const ZALO_URL = "https://zalo.me/0868464658";

function HelpLine({ orderCode }: { orderCode: number | string }) {
  return (
    <p className="mt-4 text-[0.82rem] leading-[1.65]" style={{ color: "var(--ink-mute)" }}>
      Cần hỗ trợ? Nhắn Zalo{" "}
      <a href={ZALO_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: "#7da9ff" }}>0868 464 658</a>
      {" "}kèm mã đơn <strong className="text-white">#{orderCode}</strong> và ảnh giao dịch.
    </p>
  );
}

function CopyRow({ label, value, display }: { label: string; value: string; display?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b last:border-b-0" style={{ borderColor: "var(--st-06)" }}>
      <span className="text-[0.82rem]" style={{ color: "var(--ink-mute)" }}>{label}</span>
      <span className="flex items-center gap-2 min-w-0">
        <span className="text-[0.92rem] font-semibold text-white truncate">{display || value}</span>
        <button
          type="button"
          onClick={() => { navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => undefined); }}
          className="text-[0.72rem] px-2.5 min-h-[30px] rounded flex-shrink-0"
          style={{ background: "var(--st-04)", border: "1px solid var(--st-08)", color: copied ? "#5fffaa" : "var(--st-70)" }}
        >
          {copied ? "Đã chép" : "Chép"}
        </button>
      </span>
    </div>
  );
}

export default function PaymentWait({ slug, orderCode, returnStatus }: { slug: string; orderCode: string; returnStatus: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<"" | "login" | "notfound" | "network">("");
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/courses/payments/${encodeURIComponent(orderCode)}`, { cache: "no-store" });
      if (r.status === 401) { setError("login"); return null; }
      if (r.status === 404 || r.status === 400) { setError("notfound"); return null; }
      if (!r.ok) throw new Error("bad");
      const d = (await r.json()) as Info;
      setInfo(d);
      setError("");
      return d;
    } catch {
      setError("network");
      return null;
    }
  }, [orderCode]);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const d = await load();
      if (stop) return;
      if (d && d.status !== "pending") return;
      timer.current = window.setTimeout(tick, d ? 5000 : 10000);
    };
    tick();
    return () => { stop = true; if (timer.current) window.clearTimeout(timer.current); };
  }, [load]);

  if (error === "login") {
    return (
      <Box>
        <h1 className="t-h3 text-white mb-2">Đăng nhập để xem đơn thanh toán</h1>
        <p className="t-body mb-5" style={{ color: "var(--ink-mute)" }}>Đơn này gắn với tài khoản đã bấm mua khoá học.</p>
        <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/courses/${slug}/thanh-toan/${orderCode}`)}`} className="btn btn-primary">Đăng nhập</Link>
      </Box>
    );
  }
  if (error === "notfound") {
    return (
      <Box>
        <h1 className="t-h3 text-white mb-2">Không tìm thấy đơn thanh toán</h1>
        <p className="t-body mb-5" style={{ color: "var(--ink-mute)" }}>Mã đơn không đúng hoặc không thuộc tài khoản đang đăng nhập.</p>
        <Link href={`/courses/${slug}`} className="btn btn-ghost">Quay lại khoá học</Link>
      </Box>
    );
  }
  if (!info) {
    return (
      <Box>
        <div className="flex items-center gap-3" style={{ color: "var(--ink-mute)" }}>
          <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
          {error === "network" ? "Mất kết nối, đang thử lại..." : "Đang tải đơn thanh toán..."}
        </div>
      </Box>
    );
  }

  const title = info.course?.title || "Khoá học";

  if (info.status === "paid") {
    return (
      <Box>
        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-4" style={{ background: "rgba(95,255,170,0.12)", border: "1px solid rgba(95,255,170,0.4)" }}>
          <Icon name="check" size={24} color="#5fffaa" strokeWidth={3} />
        </div>
        <h1 className="t-h3 text-white mb-2">Thanh toán thành công</h1>
        <p className="t-body mb-6" style={{ color: "var(--ink-soft)" }}>
          Khoá <strong className="text-white">{title}</strong> đã được mở cho tài khoản của bạn. Email xác nhận đang trên đường tới hộp thư.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={info.learnUrl || "/account/courses"} className="btn btn-primary"><Icon name="play" size={16} /> Vào học ngay</Link>
          <Link href="/account/courses" className="btn btn-ghost">Khoá học của tôi</Link>
        </div>
      </Box>
    );
  }

  if (info.status === "cancelled" || info.status === "expired") {
    return (
      <Box>
        <h1 className="t-h3 text-white mb-2">{info.status === "expired" ? "Đơn đã hết hạn" : "Đơn đã huỷ"}</h1>
        <p className="t-body mb-5" style={{ color: "var(--ink-mute)" }}>
          Nếu bạn đã chuyển khoản cho đơn #{info.orderCode}, đừng lo: nhắn mình kèm ảnh giao dịch để được mở khoá thủ công.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/courses/${slug}#mua`} className="btn btn-primary">Tạo đơn mới</Link>
          <Link href="/courses" className="btn btn-ghost">Xem khoá học khác</Link>
        </div>
        <HelpLine orderCode={info.orderCode} />
      </Box>
    );
  }

  return (
    <Box>
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <span className="text-[0.72rem] uppercase tracking-[0.16em] font-bold" style={{ color: "#7da9ff" }}>Đơn #{info.orderCode}</span>
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[0.7rem] font-bold" style={{ background: "rgba(255,212,121,0.12)", color: "#ffd479", border: "1px solid rgba(255,212,121,0.35)" }}>
          <Icon name="clock" size={12} /> Chờ thanh toán
        </span>
      </div>
      <h1 className="t-h3 text-white mb-1.5">Thanh toán khoá {title}</h1>
      <p className="t-body mb-6" style={{ color: "var(--ink-mute)" }}>
        Số tiền <strong className="text-white">{vnd(info.amount)}</strong>.{" "}
        {info.method === "bank" ? "Quét mã QR bằng app ngân hàng, giữ nguyên nội dung chuyển khoản." : "Hoàn tất thanh toán trên trang PayOS."}
      </p>

      {returnStatus === "cancelled" && (
        <div className="rounded-lg px-4 py-3 mb-5 text-[0.86rem]" style={{ background: "rgba(255,212,121,0.08)", border: "1px solid rgba(255,212,121,0.3)", color: "#ffd479" }}>
          Bạn vừa đóng trang thanh toán. Đơn vẫn còn hiệu lực, có thể thanh toán lại bên dưới.
        </div>
      )}

      {error === "network" && (
        <div className="rounded-lg px-4 py-3 mb-5 text-[0.86rem]" role="status" style={{ background: "rgba(255,90,114,0.08)", border: "1px solid rgba(255,90,114,0.3)", color: "#ff8a9b" }}>
          Mất kết nối, đang thử cập nhật lại. Nếu đã chuyển khoản, cứ giữ trang này hoặc quay lại sau.
        </div>
      )}

      {((info.method === "bank" && !info.bank) || (info.method === "payos" && !info.checkoutUrl)) && (
        <div className="rounded-lg px-4 py-3 mb-5 text-[0.86rem]" role="alert" style={{ background: "rgba(255,90,114,0.08)", border: "1px solid rgba(255,90,114,0.3)", color: "#ff8a9b" }}>
          Chưa hiển thị được thông tin thanh toán. Tải lại trang; nếu vẫn lỗi, bấm "Tạo đơn mới" ở trang khoá học hoặc nhắn mình.
        </div>
      )}

      {info.method === "payos" && info.checkoutUrl && (
        <a href={info.checkoutUrl} className="btn btn-primary mb-6"><Icon name="credit-card" size={16} /> Mở trang thanh toán</a>
      )}

      {info.method === "bank" && info.bank && (
        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6 items-start mb-6">
          <div className="rounded-xl p-3 bg-white mx-auto md:mx-0 w-full max-w-[260px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.bank.qrUrl} alt={`Mã VietQR đơn ${info.orderCode}`} className="w-full h-auto" />
          </div>
          <div className="rounded-xl px-4 py-1" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
            <CopyRow label="Ngân hàng" value={info.bank.bankName} />
            <CopyRow label="Số tài khoản" value={info.bank.accountNumber} />
            <CopyRow label="Chủ tài khoản" value={info.bank.accountName} />
            <CopyRow label="Số tiền" value={String(info.bank.amount)} display={vnd(info.bank.amount)} />
            <CopyRow label="Nội dung CK" value={info.bank.memo} />
            <p className="py-2.5 text-[0.76rem] leading-[1.55]" style={{ color: "#ffd479" }}>
              Ghi đúng nội dung <strong>{info.bank.memo}</strong> để hệ thống nhận ra đơn của bạn.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-xl p-4" style={{ background: "rgba(20,110,245,0.06)", border: "1px solid rgba(20,110,245,0.2)" }}>
        <span className="mt-1 w-3 h-3 rounded-full border-2 border-t-transparent animate-spin flex-shrink-0" style={{ borderColor: "#7da9ff", borderTopColor: "transparent" }} />
        <div className="text-[0.86rem] leading-[1.65]" style={{ color: "var(--ink-soft)" }}>
          Trang tự cập nhật khi nhận được tiền, không cần tải lại.
          {info.method === "bank" && " Chuyển khoản ngân hàng được xác nhận trong giờ làm việc, thường dưới 2 giờ. Bạn sẽ nhận email khi khoá được mở."}
          {info.expiresAt && <span className="block mt-1" style={{ color: "var(--ink-mute)" }}>Đơn hiệu lực đến {new Date(info.expiresAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}.</span>}
        </div>
      </div>
      <HelpLine orderCode={info.orderCode} />
    </Box>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <div className="glass rounded-2xl p-6 md:p-8">{children}</div>;
}
