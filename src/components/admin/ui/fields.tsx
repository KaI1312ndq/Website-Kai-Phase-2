"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/icons/Icon";
import { AdminButton, Notice, Select, TextInput, api } from "./primitives";
import { MediaPickerModal, uploadToStorage } from "./media";

/** Ảnh đơn: tải lên, chọn từ thư viện, dán URL, (tuỳ chọn) tạo bằng AI. */
export function ImageField({
  value,
  onChange,
  folder,
  ai,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  folder?: string;
  ai?: { onGenerate: (customVisual: string) => Promise<string | null> };
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [visual, setVisual] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy("Đang tải ảnh...");
    setError(null);
    try {
      const r = await uploadToStorage(file, { folder, kind: "image" });
      onChange(r.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload lỗi");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="space-y-2"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) void upload(f);
      }}
    >
      {value ? (
        <div className="adm-image-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" />
          <button type="button" className="adm-image-remove" aria-label="Bỏ ảnh" onClick={() => onChange(null)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : (
        <button type="button" className="adm-image-drop" onClick={() => inputRef.current?.click()}>
          <Icon name="image" size={22} />
          <span>Kéo thả hoặc bấm để tải ảnh</span>
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <div className="flex flex-wrap gap-1.5">
        <AdminButton variant="subtle" icon="upload" onClick={() => inputRef.current?.click()} disabled={!!busy}>Tải lên</AdminButton>
        <AdminButton variant="subtle" icon="image" onClick={() => setPicker(true)} disabled={!!busy}>Thư viện</AdminButton>
        {ai && <AdminButton variant="subtle" icon="sparkles" onClick={() => setAiOpen((v) => !v)} disabled={!!busy}>Tạo bằng AI</AdminButton>}
      </div>
      {aiOpen && ai && (
        <div className="adm-subpanel space-y-2">
          <TextInput value={visual} onChange={(e) => setVisual(e.target.value)} placeholder="Mô tả hình ảnh (để trống = theo chuyên mục)" />
          <AdminButton
            variant="primary"
            icon="sparkles"
            disabled={!!busy}
            onClick={async () => {
              setBusy("AI đang vẽ ảnh, mất khoảng 20-60 giây...");
              setError(null);
              try {
                const url = await ai.onGenerate(visual);
                if (url) {
                  onChange(url);
                  setAiOpen(false);
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : "Lỗi tạo ảnh");
              } finally {
                setBusy(null);
              }
            }}
          >
            Tạo ảnh bìa
          </AdminButton>
        </div>
      )}
      <TextInput value={value || ""} onChange={(e) => onChange(e.target.value.trim() || null)} placeholder="Hoặc dán URL ảnh" />
      {busy && <p className="adm-help">{busy}</p>}
      {error && <Notice tone="error" onClose={() => setError(null)}>{error}</Notice>}
      {picker && (
        <MediaPickerModal
          folder={folder}
          onClose={() => setPicker(false)}
          onPick={(url) => {
            onChange(url);
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}

/** Nhiều ảnh (mockup...). */
export function ImagesField({ value, onChange, folder }: { value: string[]; onChange: (v: string[]) => void; folder?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(files: FileList) {
    setBusy(true);
    setError(null);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files)) {
        const r = await uploadToStorage(f, { folder, kind: "image" });
        if (r.url) urls.push(r.url);
      }
      onChange([...value, ...urls]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload lỗi");
    } finally {
      setBusy(false);
    }
  }

  function move(i: number, d: -1 | 1) {
    const next = [...value];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {value.map((url, i) => (
            <div key={url + i} className="adm-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" />
              <div className="adm-thumb-actions">
                <button type="button" aria-label="Lên" onClick={() => move(i, -1)}><Icon name="arrow-left" size={12} /></button>
                <button type="button" aria-label="Xuống" onClick={() => move(i, 1)}><Icon name="arrow-right" size={12} /></button>
                <button type="button" aria-label="Xoá" onClick={() => onChange(value.filter((_, k) => k !== i))}><Icon name="x" size={12} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
      <div className="flex flex-wrap gap-1.5">
        <AdminButton variant="subtle" icon="upload" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? "Đang tải..." : "Tải lên"}</AdminButton>
        <AdminButton variant="subtle" icon="image" onClick={() => setPicker(true)}>Thư viện</AdminButton>
      </div>
      {error && <Notice tone="error" onClose={() => setError(null)}>{error}</Notice>}
      {picker && (
        <MediaPickerModal
          folder={folder}
          onClose={() => setPicker(false)}
          onPick={(url) => {
            onChange([...value, url]);
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}

/** Danh sách chuỗi (tags, bullets): Enter hoặc dấu phẩy để thêm. */
export function TagsField({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  function add(raw: string) {
    const parts = raw.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    onChange([...value, ...parts.filter((p) => !value.includes(p))]);
    setDraft("");
  }
  return (
    <div className="adm-tags">
      {value.map((t, i) => (
        <span key={t + i} className="adm-tag">
          {t}
          <button type="button" aria-label={`Bỏ ${t}`} onClick={() => onChange(value.filter((_, k) => k !== i))}>
            <Icon name="x" size={11} />
          </button>
        </span>
      ))}
      <input
        className="adm-tags-input"
        value={draft}
        placeholder={value.length ? "" : placeholder || "Gõ rồi nhấn Enter"}
        onChange={(e) => {
          if (e.target.value.includes(",")) add(e.target.value);
          else setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft && add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/\n|,/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
      />
    </div>
  );
}

/** File: công khai (trả URL) hoặc riêng tư (lưu path + tên). */
export function FileField({
  value,
  name,
  onChange,
  folder,
  privateBucket,
}: {
  value: string | null;
  name?: string | null;
  onChange: (value: string | null, name: string | null) => void;
  folder?: string;
  privateBucket?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const r = await uploadToStorage(file, { folder, bucket: privateBucket ? "private-files" : "media" });
      onChange(privateBucket ? r.path : r.url, file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload lỗi");
    } finally {
      setBusy(false);
    }
  }

  const display = name || (value ? value.split("/").pop() : null);
  return (
    <div className="space-y-2">
      {value ? (
        <div className="adm-file-row">
          <Icon name="file" size={16} />
          <span className="truncate flex-1" title={value}>{display}</span>
          {!privateBucket && (
            <a href={value} target="_blank" rel="noopener noreferrer" className="adm-icon-btn" aria-label="Mở file">
              <Icon name="external-link" size={14} />
            </a>
          )}
          <button type="button" className="adm-icon-btn" aria-label="Bỏ file" onClick={() => onChange(null, null)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : (
        <p className="adm-help">Chưa có file.</p>
      )}
      <input ref={inputRef} type="file" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <AdminButton variant="subtle" icon="upload" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? "Đang tải lên..." : value ? "Thay file" : "Tải file lên"}
      </AdminButton>
      {!privateBucket && <TextInput value={value || ""} onChange={(e) => onChange(e.target.value.trim() || null, null)} placeholder="Hoặc dán URL file" />}
      {error && <Notice tone="error" onClose={() => setError(null)}>{error}</Notice>}
    </div>
  );
}

/** Chọn bản ghi của resource khác (vd sản phẩm cho đánh giá). */
export function RefField({ resource, value, onChange, labelKey = "title" }: { resource: string; value: string | null; onChange: (v: string | null) => void; labelKey?: string }) {
  const [options, setOptions] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    api<{ items: Record<string, unknown>[] }>(`/api/admin/content/${resource}?pageSize=500`)
      .then((d) => setOptions(d.items.map((x) => ({ id: String(x.id), label: String(x[labelKey] ?? x.id) }))))
      .catch(() => setOptions([]));
  }, [resource, labelKey]);
  return (
    <Select value={value || ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">- Chọn -</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </Select>
  );
}
