"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";
import { api, Badge, fmtBytes } from "./ui";
import type { AdminAsset } from "./types";

const STATUS_LABEL: Record<string, { text: string; tone: "green" | "blue" | "amber" | "red" | "gray" }> = {
  uploading: { text: "Đang tải lên", tone: "amber" },
  processing: { text: "Đang xử lý", tone: "blue" },
  ready: { text: "Sẵn sàng", tone: "green" },
  failed: { text: "Lỗi", tone: "red" },
};

async function putChunk(assetId: string, offset: number, blob: Blob): Promise<number> {
  const r = await fetch(`/api/admin/courses/video/${assetId}/chunk?offset=${offset}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: blob,
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 409 && typeof d.offset === "number") return d.offset;
  if (!r.ok) throw new Error(d.error || `Lỗi ${r.status}`);
  return d.offset as number;
}

/** Tải video bài học lên server theo từng phần (8MB), tự thử lại, rồi theo dõi trạng thái xử lý HLS. */
export default function VideoUpload({ lessonId, asset, onChanged }: { lessonId: string; asset: AdminAsset | null; onChanged: () => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [live, setLive] = useState<AdminAsset | null>(asset);
  const cancelRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setLive(asset); }, [asset]);

  // Poll khi đang xử lý.
  useEffect(() => {
    if (!live || (live.status !== "processing" && live.status !== "uploading") || progress !== null) return;
    const t = window.setInterval(async () => {
      try {
        const d = await api<{ asset: AdminAsset }>(`/api/admin/courses/video/${live.id}`);
        setLive(d.asset);
        if (d.asset.status === "ready" || d.asset.status === "failed") onChanged();
      } catch { /* thử lại lượt sau */ }
    }, 8000);
    return () => window.clearInterval(t);
  }, [live, progress, onChanged]);

  async function upload(file: File) {
    setErr("");
    cancelRef.current = false;
    setProgress(0);
    try {
      const init = await api<{ assetId: string; chunkSize: number }>("/api/admin/courses/video", {
        method: "POST",
        json: { filename: file.name, size: file.size },
      });
      const { assetId, chunkSize } = init;
      let offset = 0;
      let failures = 0;
      while (offset < file.size) {
        if (cancelRef.current) throw new Error("Đã huỷ tải lên");
        const end = Math.min(file.size, offset + chunkSize);
        try {
          offset = await putChunk(assetId, offset, file.slice(offset, end));
          failures = 0;
          setProgress(Math.round((offset / file.size) * 100));
        } catch (e) {
          failures += 1;
          if (failures > 5) throw e;
          await new Promise((r) => setTimeout(r, 1500 * failures));
          const s = await api<{ offset: number }>(`/api/admin/courses/video/${assetId}/chunk`).catch(() => ({ offset }));
          offset = s.offset;
        }
      }
      await api(`/api/admin/courses/video/${assetId}/complete`, { method: "POST", json: { lessonId } });
      setProgress(null);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Tải lên lỗi");
      setProgress(null);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function retry() {
    if (!live) return;
    try {
      await api(`/api/admin/courses/video/${live.id}`, { method: "POST", json: { action: "retry" } });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không thử lại được");
    }
  }

  async function detach() {
    if (!confirm("Gỡ video khỏi bài này? File trên kho video vẫn giữ.")) return;
    try {
      await api(`/api/admin/courses/lessons/${lessonId}`, { method: "PATCH", json: { video_asset_id: null } });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không gỡ được");
    }
  }

  const st = live ? STATUS_LABEL[live.status] : null;

  return (
    <div className="rounded-xl p-4 space-y-3" style={{ background: "var(--st-03)", border: "1px solid var(--st-08)" }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="video" size={16} color="#7da9ff" />
          <span className="text-[0.86rem] font-semibold text-white">Video bài học</span>
          {st && <Badge tone={st.tone}>{st.text}</Badge>}
        </div>
        {live && (
          <div className="flex items-center gap-2">
            {live.status === "failed" && <button type="button" onClick={retry} className="text-[0.78rem] font-semibold" style={{ color: "#7da9ff" }}>Xử lý lại</button>}
            <button type="button" onClick={detach} className="text-[0.78rem] font-semibold" style={{ color: "#ff8a9b" }}>Gỡ video</button>
          </div>
        )}
      </div>

      {live && (
        <div className="text-[0.78rem] space-y-0.5" style={{ color: "var(--ink-mute)" }}>
          <div className="truncate">{live.original_filename || "video"} · {fmtBytes(live.size_bytes)}</div>
          {live.status === "ready" && (
            <div>
              {live.duration_sec ? `${Math.floor(live.duration_sec / 60)} phút ${live.duration_sec % 60} giây · ` : ""}
              {(live.renditions || []).map((r) => r.name).join(", ")}
            </div>
          )}
          {live.status === "processing" && <div>Worker trên máy chủ đang chuyển sang HLS. Thường mất 0.5 đến 2 lần độ dài video.</div>}
          {live.status === "uploading" && progress === null && <div>Lần tải trước chưa xong. Chọn lại file để tải lên lại.</div>}
          {live.status === "failed" && live.error && <div style={{ color: "#ff8a9b" }}>{live.error}</div>}
        </div>
      )}

      {progress !== null ? (
        <div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--st-08)" }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, background: "linear-gradient(90deg, #4ad6ff, #7a3dff)" }} />
          </div>
          <div className="flex items-center justify-between mt-1.5 text-[0.76rem]" style={{ color: "var(--ink-mute)" }}>
            <span>Đang tải lên {progress}%. Giữ tab này mở.</span>
            <button type="button" onClick={() => { cancelRef.current = true; }} style={{ color: "#ff8a9b" }}>Huỷ</button>
          </div>
        </div>
      ) : (
        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-[0.82rem] font-semibold" style={{ background: "rgba(20,110,245,0.10)", border: "1px solid rgba(20,110,245,0.3)", color: "#7da9ff" }}>
          <Icon name="upload" size={15} /> {live ? "Thay video khác" : "Chọn file video"}
          <input ref={inputRef} type="file" accept="video/mp4,video/quicktime,video/x-m4v,video/x-matroska,video/webm,.mp4,.mov,.m4v,.mkv,.webm" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
        </label>
      )}
      {err && <div className="text-[0.8rem]" style={{ color: "#ff8a9b" }}>{err}</div>}
    </div>
  );
}
