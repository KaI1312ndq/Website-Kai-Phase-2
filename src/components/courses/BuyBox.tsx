"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/components/icons/Icon";

type Access = { signedIn: boolean; enrolled: boolean; learnUrl?: string };

export default function BuyBox({ slug, priceText, oldPriceText, discountPct, isFree, perks }: {
  slug: string;
  priceText: string;
  oldPriceText?: string;
  discountPct?: number;
  isFree: boolean;
  perks: string[];
}) {
  const [access, setAccess] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    fetch(`/api/courses/${slug}/access`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (alive) setAccess({ signedIn: Boolean(d.signedIn), enrolled: Boolean(d.enrolled), learnUrl: d.learnUrl }); })
      .catch(() => { if (alive) setAccess({ signedIn: false, enrolled: false }); });
    return () => { alive = false; };
  }, [slug]);

  async function buy() {
    setErr("");
    if (access && !access.signedIn) {
      window.location.href = `/sign-in?redirect_url=${encodeURIComponent(`/courses/${slug}#mua`)}`;
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/courses/${slug}/checkout`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) {
        window.location.href = `/sign-in?redirect_url=${encodeURIComponent(`/courses/${slug}#mua`)}`;
        return;
      }
      if (!r.ok) throw new Error(d.error || "Không tạo được đơn thanh toán");
      if (d.enrolled && d.learnUrl) { window.location.href = d.learnUrl; return; }
      if (d.mode === "payos" && d.checkoutUrl) { window.location.href = d.checkoutUrl; return; }
      if (d.waitUrl) { window.location.href = d.waitUrl; return; }
      throw new Error("Phản hồi không hợp lệ, thử lại giúp mình");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Có lỗi, thử lại sau");
      setBusy(false);
    }
  }

  const enrolled = access?.enrolled;

  return (
    <div id="mua" className="rounded-2xl p-6 scroll-mt-28" style={{
      background: "linear-gradient(160deg, rgba(20,110,245,0.16) 0%, rgba(122,61,255,0.14) 60%, var(--db-85) 100%)",
      border: "1px solid rgba(74,214,255,0.35)",
      boxShadow: "0 24px 60px rgba(20,110,245,0.18)",
    }}>
      {oldPriceText && (
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[0.95rem] line-through" style={{ color: "var(--ink-mute)" }}>{oldPriceText}</span>
          {discountPct ? (
            <span className="text-[0.68rem] font-bold px-2 py-0.5 rounded" style={{ background: "rgba(255,90,114,0.15)", color: "#ff8a9b", border: "1px solid rgba(255,90,114,0.35)" }}>-{discountPct}%</span>
          ) : null}
        </div>
      )}
      <div className="text-[2.1rem] font-bold tracking-tight leading-none grad-text mb-4">{priceText}</div>

      {enrolled ? (
        <Link href={access?.learnUrl || `/learn/${slug}`} className="btn btn-primary w-full justify-center">
          <Icon name="play" size={16} /> Vào học ngay
        </Link>
      ) : (
        <button type="button" onClick={buy} disabled={busy || !access} className="btn btn-primary w-full justify-center disabled:opacity-60">
          {busy ? "Đang tạo đơn..." : isFree ? "Đăng ký học miễn phí" : access && !access.signedIn ? "Đăng nhập để mua khoá" : "Mua khoá học"}
        </button>
      )}
      {err && <p className="mt-3 text-[0.84rem]" style={{ color: "#ff8a9b" }}>{err}</p>}
      {enrolled && <p className="mt-3 text-[0.82rem]" style={{ color: "#5fffaa" }}>Bạn đã sở hữu khoá này.</p>}

      <ul className="mt-5 pt-5 space-y-2.5" style={{ borderTop: "1px solid var(--st-08)" }}>
        {perks.map((p) => (
          <li key={p} className="flex items-start gap-2 text-[0.88rem]" style={{ color: "var(--st-78)" }}>
            <span className="mt-0.5 flex-shrink-0"><Icon name="check" size={14} color="#4ad6ff" strokeWidth={3} /></span>
            <span>{p}</span>
          </li>
        ))}
      </ul>
      {!isFree && !enrolled && (
        <p className="mt-4 text-[0.78rem] leading-[1.6]" style={{ color: "var(--ink-mute)" }}>
          Thanh toán qua QR ngân hàng. Khoá được mở tự động sau khi hệ thống ghi nhận tiền.
        </p>
      )}
    </div>
  );
}
