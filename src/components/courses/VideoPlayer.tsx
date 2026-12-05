"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SPEED_KEY = "kai-video-speed";
const SAVE_EVERY_MS = 15000;

type Props = {
  assetId: string;
  /** Có lessonId + track=true -> lưu vị trí xem và tự đánh dấu hoàn thành khi xem quá 90%. */
  lessonId?: string;
  track?: boolean;
  initialPosition?: number;
  alreadyCompleted?: boolean;
  autoPlay?: boolean;
  onCompleted?: () => void;
};

type HlsLike = { destroy: () => void };

function saveProgress(lessonId: string, body: Record<string, unknown>, beacon = false) {
  const payload = JSON.stringify({ lessonId, ...body });
  if (beacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
    navigator.sendBeacon("/api/learn/progress", new Blob([payload], { type: "application/json" }));
    return Promise.resolve();
  }
  return fetch("/api/learn/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
}

export default function VideoPlayer({ assetId, lessonId, track = false, initialPosition = 0, alreadyCompleted = false, autoPlay = false, onCompleted }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(alreadyCompleted);
  const lastSavedRef = useRef(0);
  const [error, setError] = useState<string>("");
  const [speed, setSpeed] = useState(1);
  const [resumeAt, setResumeAt] = useState(0);
  const [loading, setLoading] = useState(true);

  const src = `/api/learn/hls/${assetId}/master.m3u8`;
  const tracking = Boolean(track && lessonId);

  // Gắn nguồn HLS: Safari phát native, trình duyệt khác dùng hls.js (import động).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let hls: HlsLike | null = null;
    let cancelled = false;
    setError("");
    setLoading(true);

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) {
            setError("Trình duyệt không hỗ trợ phát video này. Hãy thử Chrome, Edge hoặc Safari bản mới.");
            return;
          }
          const inst = new Hls({ maxBufferLength: 30 });
          inst.on(Hls.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              const code = (data.response as { code?: number } | undefined)?.code;
              if (code === 401 || code === 403) {
                setError("Bạn chưa có quyền xem video này. Đăng nhập đúng tài khoản đã mua khoá.");
                inst.destroy();
              } else {
                inst.startLoad();
              }
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              inst.recoverMediaError();
            } else {
              setError("Không phát được video. Tải lại trang hoặc thử lại sau ít phút.");
              inst.destroy();
            }
          });
          inst.loadSource(src);
          inst.attachMedia(video);
          hls = inst;
        })
        .catch(() => setError("Không tải được trình phát video. Tải lại trang giúp mình."));
    }

    return () => {
      cancelled = true;
      if (hls) hls.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);

  // Tốc độ phát nhớ theo trình duyệt.
  useEffect(() => {
    const saved = Number(typeof window !== "undefined" ? window.localStorage.getItem(SPEED_KEY) : 1);
    if (SPEEDS.includes(saved)) setSpeed(saved);
  }, []);
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed]);

  const changeSpeed = (s: number) => {
    setSpeed(s);
    try { window.localStorage.setItem(SPEED_KEY, String(s)); } catch { /* bỏ qua */ }
  };

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = speed;
    const d = v.duration || 0;
    if (initialPosition > 5 && (!d || initialPosition < d - 10)) {
      v.currentTime = initialPosition;
      setResumeAt(initialPosition);
    }
    if (autoPlay) v.play().catch(() => undefined);
  };

  const flush = useCallback((beacon = false) => {
    const v = videoRef.current;
    if (!tracking || !v || !lessonId) return;
    const pos = Math.floor(v.currentTime || 0);
    if (pos <= 0 || Math.abs(pos - lastSavedRef.current) < 2) return;
    lastSavedRef.current = pos;
    saveProgress(lessonId, { positionSec: pos }, beacon);
  }, [tracking, lessonId]);

  // Lưu định kỳ khi đang phát + khi rời trang.
  useEffect(() => {
    if (!tracking) return;
    const timer = window.setInterval(() => {
      const v = videoRef.current;
      if (v && !v.paused) flush();
    }, SAVE_EVERY_MS);
    const onHide = () => { if (document.visibilityState === "hidden") flush(true); };
    const onPageHide = () => flush(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flush(true);
    };
  }, [tracking, flush]);

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!tracking || !v || !lessonId || completedRef.current) return;
    if (v.duration > 0 && v.currentTime / v.duration >= 0.9) {
      completedRef.current = true;
      saveProgress(lessonId, { positionSec: Math.floor(v.currentTime), completed: true }).then(() => onCompleted?.());
    }
  };

  return (
    <div>
      <div className="relative w-full aspect-video rounded-xl overflow-hidden" style={{ background: "#000", border: "1px solid var(--line)" }}>
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full"
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onPause={() => flush()}
          onEnded={() => flush()}
          onLoadedData={() => setLoading(false)}
          onCanPlay={() => setLoading(false)}
          onWaiting={() => setLoading(true)}
          onPlaying={() => setLoading(false)}
          onError={() => {
            // Safari phát HLS native: lỗi không đi qua hls.js nên bắt ở đây.
            if (videoRef.current?.canPlayType("application/vnd.apple.mpegurl")) {
              setError("Không phát được video. Kiểm tra bạn đang đăng nhập đúng tài khoản đã mua khoá, rồi tải lại trang.");
            }
          }}
        />
        {loading && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none" style={{ background: "rgba(0,0,0,0.35)" }} role="status" aria-live="polite">
            <span className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(255,255,255,0.25)", borderTopColor: "#7da9ff" }} />
            <span className="text-[0.82rem]" style={{ color: "#f1f1f1" }}>Đang tải video...</span>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center" style={{ background: "rgba(0,0,0,0.82)" }}>
            <Icon name="alert-triangle" size={28} color="#ffd479" />
            <p className="text-[0.92rem] max-w-[420px]" style={{ color: "#f1f1f1" }}>{error}</p>
            <button type="button" onClick={() => window.location.reload()} className="btn btn-ghost text-[0.85rem]">
              <Icon name="refresh" size={15} /> Tải lại trang
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap mt-3">
        <div className="text-[0.8rem]" style={{ color: "var(--ink-mute)" }}>
          {resumeAt > 0 ? `Đang xem tiếp từ ${Math.floor(resumeAt / 60)}:${String(Math.floor(resumeAt % 60)).padStart(2, "0")}` : " "}
        </div>
        <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Tốc độ phát">
          <span className="text-[0.75rem] mr-1" style={{ color: "var(--ink-mute)" }}>Tốc độ</span>
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => changeSpeed(s)}
              className="px-2 min-h-[32px] rounded-md text-[0.75rem] font-semibold transition"
              style={{
                background: speed === s ? "rgba(20,110,245,0.18)" : "var(--st-04)",
                border: `1px solid ${speed === s ? "rgba(74,214,255,0.5)" : "var(--st-08)"}`,
                color: speed === s ? "#7ee2ff" : "var(--st-70)",
              }}
              aria-pressed={speed === s}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
