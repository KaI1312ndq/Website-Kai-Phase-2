"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";
import { AdminButton, Modal, Notice, TextInput, api, formatBytes, formatDate } from "./primitives";

export type MediaItem = {
  id: string;
  bucket: string;
  path: string;
  url: string | null;
  mime: string | null;
  size: number | null;
  alt: string | null;
  created_at: string;
};

export type UploadResult = { id: string | null; url: string | null; path: string; name: string; bucket: string };

export async function uploadToStorage(file: File, opts: { folder?: string; bucket?: "media" | "private-files"; kind?: "image" } = {}): Promise<UploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", opts.folder || "uploads");
  if (opts.bucket) fd.append("bucket", opts.bucket);
  if (opts.kind) fd.append("kind", opts.kind);
  return api<UploadResult>("/api/admin/upload", { method: "POST", body: fd });
}

/** Lưới thư viện media: dùng cho trang Media và hộp chọn ảnh. */
export function MediaGrid({
  onPick,
  imagesOnly,
  folder = "uploads",
  pageSize = 48,
}: {
  onPick?: (item: MediaItem) => void;
  imagesOnly?: boolean;
  folder?: string;
  pageSize?: number;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (query) sp.set("q", query);
      if (imagesOnly) sp.set("kind", "image");
      const data = await api<{ items: MediaItem[]; total: number }>(`/api/admin/media?${sp}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải media");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, query, imagesOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onFiles(files: FileList | File[]) {
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) {
        await uploadToStorage(f, { folder, kind: imagesOnly ? "image" : undefined });
      }
      setPage(1);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload lỗi");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: MediaItem) {
    if (!confirm(`Xoá vĩnh viễn file "${item.path}"? Bài viết đang dùng ảnh này sẽ bị mất ảnh.`)) return;
    try {
      await api(`/api/admin/media?id=${item.id}`, { method: "DELETE" });
      setSelected(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi xoá");
    }
  }

  async function saveAlt(item: MediaItem, alt: string) {
    try {
      await api("/api/admin/media", { method: "PATCH", body: JSON.stringify({ id: item.id, alt }) });
      setItems((list) => list.map((x) => (x.id === item.id ? { ...x, alt } : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi lưu alt");
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) void onFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <form
          className="flex items-center gap-2 flex-1 min-w-[200px]"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(q.trim());
          }}
        >
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên file hoặc alt..." />
          <AdminButton type="submit" icon="search">Tìm</AdminButton>
        </form>
        <input ref={inputRef} type="file" hidden multiple accept={imagesOnly ? "image/*" : undefined} onChange={(e) => e.target.files && onFiles(e.target.files)} />
        <AdminButton variant="primary" icon="upload" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? "Đang tải lên..." : "Tải lên"}
        </AdminButton>
      </div>
      {error && <div className="mb-3"><Notice tone="error" onClose={() => setError(null)}>{error}</Notice></div>}
      <p className="text-[0.75rem] mb-3" style={{ color: "var(--ink-faint)" }}>Kéo thả file vào đây để tải lên. {total} file.</p>

      {loading ? (
        <div className="adm-media-grid">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="adm-media-tile adm-skeleton" />)}</div>
      ) : items.length === 0 ? (
        <div className="adm-empty">Chưa có file nào.</div>
      ) : (
        <div className="adm-media-grid">
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              className={`adm-media-tile${selected?.id === it.id ? " is-selected" : ""}`}
              onClick={() => (onPick ? onPick(it) : setSelected(it))}
              title={it.path}
            >
              {it.mime?.startsWith("image/") && it.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.url} alt={it.alt || ""} loading="lazy" />
              ) : (
                <span className="adm-media-file">
                  <Icon name={it.mime?.startsWith("video/") ? "video" : "file"} size={28} />
                  <span>{it.path.split("/").pop()}</span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <AdminButton icon="arrow-left" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</AdminButton>
          <span className="text-[0.8rem]" style={{ color: "var(--ink-mute)" }}>Trang {page}/{pages}</span>
          <AdminButton disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Sau</AdminButton>
        </div>
      )}

      {selected && !onPick && (
        <Modal title="Chi tiết file" onClose={() => setSelected(null)} wide>
          <div className="grid md:grid-cols-[1fr_280px] gap-5">
            <div className="adm-media-preview">
              {selected.mime?.startsWith("image/") && selected.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={selected.url} alt={selected.alt || ""} />
              ) : (
                <Icon name="file" size={48} />
              )}
            </div>
            <div className="space-y-3 text-[0.82rem]" style={{ color: "var(--ink-soft)" }}>
              <div className="break-all"><b>Đường dẫn:</b> {selected.path}</div>
              <div><b>Loại:</b> {selected.mime || "-"}</div>
              <div><b>Dung lượng:</b> {formatBytes(selected.size)}</div>
              <div><b>Ngày tải:</b> {formatDate(selected.created_at, true)}</div>
              <label className="block">
                <span className="adm-label">Alt (mô tả ảnh)</span>
                <TextInput defaultValue={selected.alt || ""} onBlur={(e) => e.target.value !== (selected.alt || "") && saveAlt(selected, e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2 pt-2">
                {selected.url && (
                  <AdminButton
                    icon={copied ? "check" : "copy"}
                    onClick={async () => {
                      await navigator.clipboard.writeText(selected.url!);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    {copied ? "Đã chép" : "Chép URL"}
                  </AdminButton>
                )}
                {selected.url && <a className="adm-btn adm-btn-ghost" href={selected.url} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={15} />Mở</a>}
                <AdminButton variant="danger" icon="trash" onClick={() => remove(selected)}>Xoá</AdminButton>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function MediaPickerModal({ onClose, onPick, folder }: { onClose: () => void; onPick: (url: string, item: MediaItem) => void; folder?: string }) {
  return (
    <Modal title="Chọn ảnh từ thư viện" onClose={onClose} wide>
      <MediaGrid imagesOnly folder={folder} pageSize={24} onPick={(it) => it.url && onPick(it.url, it)} />
    </Modal>
  );
}
