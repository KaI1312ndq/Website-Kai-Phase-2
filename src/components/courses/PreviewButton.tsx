"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/icons/Icon";
import VideoPlayer from "./VideoPlayer";

/** Nút "Xem thử" mở video bài preview trong modal (không cần đăng nhập). */
export default function PreviewButton({ assetId, title }: { assetId: string; title: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 px-2.5 min-h-[30px] rounded text-[0.72rem] font-semibold flex-shrink-0 whitespace-nowrap"
        style={{ background: "rgba(95,255,170,0.12)", color: "#5fffaa", border: "1px solid rgba(95,255,170,0.35)" }}
      >
        <Icon name="play" size={11} /> Xem thử
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.78)" }} onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={title}>
          <div className="w-full max-w-[960px] rounded-2xl p-4 md:p-5" style={{ background: "var(--bg, #0b0f1a)", border: "1px solid var(--line)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="text-[0.95rem] font-semibold text-white truncate">{title}</div>
              <button type="button" onClick={() => setOpen(false)} className="p-2 rounded-md" style={{ color: "var(--st-70)" }} aria-label="Đóng">
                <Icon name="x" size={18} />
              </button>
            </div>
            <VideoPlayer assetId={assetId} autoPlay />
          </div>
        </div>
      )}
    </>
  );
}
