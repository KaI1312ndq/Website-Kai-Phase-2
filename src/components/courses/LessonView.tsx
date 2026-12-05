"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import VideoPlayer from "./VideoPlayer";

type Props = {
  lessonId: string;
  track: boolean;
  videoAssetId: string | null;
  videoStatus: string | null;
  html: string;
  fileUrl: string | null;
  initialPosition: number;
  completed: boolean;
  nextHref: string | null;
  nextTitle: string | null;
  prevHref: string | null;
  courseHref: string;
};

export default function LessonView(p: Props) {
  const router = useRouter();
  const [done, setDone] = useState(p.completed);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function setCompleted(value: boolean) {
    if (!p.track) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/learn/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: p.lessonId, completed: value }),
      });
      if (r.ok) { setDone(value); router.refresh(); return true; }
      setErr("Chưa lưu được tiến độ. Kiểm tra kết nối rồi bấm lại.");
      return false;
    } catch {
      setErr("Mất kết nối, chưa lưu được tiến độ. Thử lại sau giây lát.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function completeAndNext() {
    if (p.track && !done) await setCompleted(true);
    if (p.nextHref) router.push(p.nextHref);
  }

  return (
    <div>
      {p.videoAssetId && (
        <div className="mb-8">
          {p.videoStatus === "ready" ? (
            <VideoPlayer
              assetId={p.videoAssetId}
              lessonId={p.lessonId}
              track={p.track}
              initialPosition={p.initialPosition}
              alreadyCompleted={p.completed}
              onCompleted={() => { setDone(true); router.refresh(); }}
            />
          ) : (
            <div className="aspect-video rounded-xl flex flex-col items-center justify-center gap-3 text-center p-6" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
              <Icon name={p.videoStatus === "failed" ? "alert-triangle" : "hourglass"} size={28} color={p.videoStatus === "failed" ? "#ffd479" : "#7da9ff"} />
              <p className="text-[0.92rem]" style={{ color: "var(--ink-soft)" }}>
                {p.videoStatus === "failed" ? "Video bài này đang lỗi, mình sẽ sửa sớm." : "Video đang được xử lý, quay lại sau ít phút nhé."}
              </p>
            </div>
          )}
        </div>
      )}

      {p.html && <div className="prose-ndq max-w-[820px]" dangerouslySetInnerHTML={{ __html: p.html }} />}

      {p.fileUrl && (
        <a href={p.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 mt-4 px-4 py-2.5 rounded-xl text-[0.9rem] font-semibold" style={{ background: "rgba(20,110,245,0.10)", border: "1px solid rgba(20,110,245,0.3)", color: "#7da9ff" }}>
          <Icon name="download" size={16} /> Tải tài liệu bài học
        </a>
      )}

      {!p.videoAssetId && !p.html && !p.fileUrl && (
        <p className="t-body" style={{ color: "var(--ink-mute)" }}>Nội dung bài này đang được cập nhật.</p>
      )}

      {err && <p className="mt-8 text-[0.84rem]" role="alert" style={{ color: "#ff8a9b" }}>{err}</p>}

      <div className={`${err ? "mt-3" : "mt-10"} pt-6 flex items-center justify-between gap-3 flex-wrap`} style={{ borderTop: "1px solid var(--line)" }}>
        <div className="flex items-center gap-2 flex-wrap">
          {p.prevHref && (
            <Link href={p.prevHref} className="btn btn-ghost text-[0.88rem]"><Icon name="chevron-left" size={16} /> Bài trước</Link>
          )}
          {p.track && (
            <button type="button" disabled={busy} onClick={() => setCompleted(!done)} className="btn btn-ghost text-[0.88rem] disabled:opacity-60" style={done ? { color: "#5fffaa", borderColor: "rgba(95,255,170,0.4)" } : undefined}>
              <Icon name="check-circle" size={16} /> {done ? "Đã hoàn thành" : "Đánh dấu hoàn thành"}
            </button>
          )}
        </div>
        {p.nextHref ? (
          <button type="button" disabled={busy} onClick={completeAndNext} className="btn btn-primary text-[0.88rem] disabled:opacity-60" title={p.nextTitle || undefined}>
            {done || !p.track ? "Bài tiếp theo" : "Hoàn thành và học tiếp"} <Icon name="chevron-right" size={16} />
          </button>
        ) : (
          <Link href={p.courseHref} className="btn btn-primary text-[0.88rem]">Về trang khoá học</Link>
        )}
      </div>
    </div>
  );
}
