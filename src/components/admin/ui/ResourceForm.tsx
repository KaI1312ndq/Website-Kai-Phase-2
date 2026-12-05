"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RichEditor, clearEditorDraft } from "@/components/editor";
import type { ContentJSON } from "@/lib/content/render";
import { ADMIN_BASE, getResource, type Field, type ResourceKey } from "@/lib/cms/resources";
import { toSlug } from "@/lib/cms/slug";
import { AdminButton, AdminHeader, AdminLinkButton, Card, FieldShell, Notice, Select, TextArea, TextInput, Toggle, api, formatDate } from "./primitives";
import { FileField, ImageField, ImagesField, RefField, TagsField } from "./fields";

type Data = Record<string, unknown>;

/** ISO -> giá trị cho input datetime-local (giờ máy người dùng) */
function toLocalInput(v: unknown): string {
  if (!v) return "";
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Dòng DB -> state form (khoá "cot.khoa" lấy từ jsonb) */
function rowToForm(fields: Field[], row: Data): Data {
  const out: Data = { ...row };
  for (const f of fields) {
    if (f.key.includes(".")) {
      const [col, sub] = f.key.split(".", 2);
      const obj = (row[col] as Data | null) || {};
      out[f.key] = obj[sub] ?? "";
    }
  }
  return out;
}

function snapshot(fields: Field[], data: Data): string {
  const o: Data = {};
  for (const f of fields) {
    o[f.key] = data[f.key] ?? null;
    if (f.nameKey) o[f.nameKey] = data[f.nameKey] ?? null;
  }
  return JSON.stringify(o);
}

export default function ResourceForm({ resource, id }: { resource: ResourceKey; id?: string }) {
  const cfg = getResource(resource)!;
  const router = useRouter();
  const isNew = !cfg.singleton && (!id || id === "new");
  const [data, setData] = useState<Data>(() => (isNew ? { ...(cfg.defaults || {}) } : {}));
  const [saved, setSaved] = useState<string>(() => (isNew ? snapshot(cfg.fields, { ...(cfg.defaults || {}) }) : ""));
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [editorKey, setEditorKey] = useState(0);
  const itemUrl = cfg.singleton ? `/api/admin/content/${resource}/1` : `/api/admin/content/${resource}/${id}`;
  const draftKey = `${resource}:${cfg.singleton ? "1" : id || "new"}`;

  useEffect(() => {
    if (isNew) return;
    let alive = true;
    setLoading(true);
    api<{ item: Data }>(itemUrl)
      .then(({ item }) => {
        if (!alive) return;
        const form = rowToForm(cfg.fields, item);
        setData(form);
        setSaved(snapshot(cfg.fields, form));
        setEditorKey((k) => k + 1);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Lỗi tải dữ liệu"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemUrl, isNew]);

  const dirty = useMemo(() => !loading && snapshot(cfg.fields, data) !== saved, [cfg.fields, data, saved, loading]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = useCallback((key: string, value: unknown) => setData((d) => ({ ...d, [key]: value })), []);

  const save = useCallback(
    async (overrides: Data = {}) => {
      setSaving(true);
      setError(null);
      setSuccess(null);
      try {
        const payload: Data = {};
        const merged = { ...data, ...overrides };
        for (const f of cfg.fields) {
          payload[f.key] = merged[f.key] ?? null;
          if (f.nameKey) payload[f.nameKey] = merged[f.nameKey] ?? null;
        }
        if (isNew) {
          const { item } = await api<{ item: Data }>(`/api/admin/content/${resource}`, { method: "POST", body: JSON.stringify(payload) });
          clearEditorDraft(draftKey);
          setSaved(snapshot(cfg.fields, rowToForm(cfg.fields, item)));
          router.replace(`${ADMIN_BASE}/${resource}/${item.id}?created=1`);
          return;
        }
        const { item } = await api<{ item: Data }>(itemUrl, { method: "PATCH", body: JSON.stringify(payload) });
        const form = rowToForm(cfg.fields, item);
        // Giữ nội dung editor đang gõ (tránh nhảy con trỏ), chỉ cập nhật phần còn lại
        setData((d) => ({ ...form, content_json: d.content_json }));
        setSaved(snapshot(cfg.fields, { ...form, content_json: merged.content_json }));
        clearEditorDraft(draftKey);
        setSuccess(`Đã lưu lúc ${new Date().toLocaleTimeString("vi-VN")}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Lỗi lưu");
      } finally {
        setSaving(false);
      }
    },
    [data, cfg.fields, isNew, resource, itemUrl, draftKey, router],
  );

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("created")) {
      setSuccess(`Đã tạo ${cfg.singular}.`);
    }
  }, [cfg.singular]);

  async function remove() {
    if (!confirm(`Xoá ${cfg.singular} này? Không thể hoàn tác.`)) return;
    try {
      await api(itemUrl, { method: "DELETE" });
      clearEditorDraft(draftKey);
      setSaved(snapshot(cfg.fields, data));
      router.push(`${ADMIN_BASE}/${resource}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi xoá");
    }
  }

  async function generateCover(customVisual: string): Promise<string | null> {
    const r = await api<{ url: string }>("/api/admin/generate-cover", {
      method: "POST",
      body: JSON.stringify({ postId: isNew ? undefined : id, category: data.category || undefined, customVisual: customVisual || undefined }),
    });
    if (!isNew) {
      // server đã ghi cover_url; đánh dấu là đã lưu cho trường này
      setSaved((s) => {
        try {
          const o = JSON.parse(s);
          o.cover_url = r.url;
          return JSON.stringify(o);
        } catch {
          return s;
        }
      });
    }
    return r.url;
  }

  function renderField(f: Field) {
    const v = data[f.key];
    const common = { id: `f-${f.key}` };
    switch (f.type) {
      case "text":
      case "url":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={f.maxLength ? `${f.help ? f.help + " " : ""}${String(v || "").length}/${f.maxLength} ký tự` : f.help}>
            <TextInput
              {...common}
              type={f.type === "url" ? "url" : "text"}
              value={String(v ?? "")}
              placeholder={f.placeholder}
              onChange={(e) => {
                set(f.key, e.target.value);
                if (!slugTouched) {
                  const slugField = cfg.fields.find((x) => x.type === "slug" && x.from === f.key);
                  if (slugField) set(slugField.key, toSlug(e.target.value));
                }
              }}
            />
          </FieldShell>
        );
      case "slug":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={cfg.publicPath ? `URL: ${cfg.publicPath({ ...data, [f.key]: v || "..." })}` : f.help}>
            <TextInput
              {...common}
              value={String(v ?? "")}
              onChange={(e) => {
                setSlugTouched(true);
                set(f.key, e.target.value.toLowerCase().replace(/\s+/g, "-"));
              }}
              onBlur={(e) => set(f.key, toSlug(e.target.value))}
            />
          </FieldShell>
        );
      case "textarea":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={f.maxLength ? `${f.help ? f.help + " " : ""}${String(v || "").length}/${f.maxLength} ký tự` : f.help}>
            <TextArea {...common} rows={f.rows || 3} value={String(v ?? "")} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
          </FieldShell>
        );
      case "number":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={f.help}>
            <TextInput {...common} type="number" inputMode="decimal" min={f.min} max={f.max} value={v === null || v === undefined ? "" : String(v)} onChange={(e) => set(f.key, e.target.value === "" ? null : e.target.value)} />
          </FieldShell>
        );
      case "boolean":
        return (
          <div key={f.key} className="adm-field adm-field-inline">
            <span className="adm-label mb-0">{f.label}</span>
            <Toggle checked={!!v} onChange={(nv) => set(f.key, nv)} label={f.label} />
          </div>
        );
      case "select":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={f.help}>
            <Select {...common} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value || null)}>
              {!f.required && <option value="">- Không chọn -</option>}
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
              {v && !f.options?.some((o) => o.value === v) ? <option value={String(v)}>{String(v)}</option> : null}
            </Select>
          </FieldShell>
        );
      case "datetime":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} htmlFor={common.id} help={f.help}>
            <TextInput
              {...common}
              type="datetime-local"
              value={toLocalInput(v)}
              onChange={(e) => set(f.key, e.target.value ? new Date(e.target.value).toISOString() : null)}
            />
          </FieldShell>
        );
      case "tags":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <TagsField value={Array.isArray(v) ? (v as string[]) : []} onChange={(nv) => set(f.key, nv)} placeholder={f.placeholder} />
          </FieldShell>
        );
      case "image":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <ImageField
              value={(v as string) || null}
              onChange={(nv) => set(f.key, nv)}
              folder={f.folder}
              ai={f.ai ? { onGenerate: generateCover } : undefined}
            />
          </FieldShell>
        );
      case "images":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <ImagesField value={Array.isArray(v) ? (v as string[]) : []} onChange={(nv) => set(f.key, nv)} folder={f.folder} />
          </FieldShell>
        );
      case "fileUrl":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <FileField value={(v as string) || null} onChange={(nv) => set(f.key, nv)} folder={f.folder} />
          </FieldShell>
        );
      case "privateFile":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <FileField
              privateBucket
              value={(v as string) || null}
              name={f.nameKey ? ((data[f.nameKey] as string) || null) : null}
              onChange={(path, name) => {
                set(f.key, path);
                if (f.nameKey) set(f.nameKey, name);
              }}
              folder={f.folder}
            />
          </FieldShell>
        );
      case "ref":
        return (
          <FieldShell key={f.key} label={f.label} required={f.required} help={f.help}>
            <RefField resource={f.ref || ""} value={(v as string) || null} onChange={(nv) => set(f.key, nv)} />
          </FieldShell>
        );
      case "richtext":
        return (
          <div key={f.key} className="adm-field">
            <span className="adm-label">{f.label}</span>
            {loading ? (
              <div className="adm-skeleton" style={{ height: 420 }} />
            ) : (
              <RichEditor
                key={editorKey}
                value={(v as ContentJSON) || null}
                onChange={(json) => set(f.key, json)}
                draftKey={draftKey}
                uploadFolder={resource}
              />
            )}
          </div>
        );
      default:
        return null;
    }
  }

  const mainFields = cfg.fields.filter((f) => !f.side);
  const sideFields = cfg.fields.filter((f) => f.side);
  const title = String(data[cfg.titleField] || "");
  const publicUrl = !isNew && cfg.publicPath ? cfg.publicPath(data) : null;
  const isLive =
    resource === "posts"
      ? data.status === "published" && (!data.published_at || new Date(String(data.published_at)).getTime() <= Date.now())
      : resource === "products"
        ? !!data.active
        : resource === "case-studies"
          ? !!data.published
          : true;

  const seoTitle = String(data.seo_title || data.title || "");
  const seoDesc = String(data.seo_description || data.excerpt || "");

  return (
    <div>
      <AdminHeader
        back={cfg.singleton ? undefined : { href: `${ADMIN_BASE}/${resource}`, label: cfg.label }}
        title={cfg.singleton ? cfg.label : isNew ? `Tạo ${cfg.singular}` : title || `Sửa ${cfg.singular}`}
        description={
          cfg.singleton
            ? cfg.description
            : !isNew && data.updated_at
              ? `Cập nhật lần cuối ${formatDate(data.updated_at, true)}`
              : undefined
        }
        actions={
          <>
            {publicUrl && isLive && <AdminLinkButton href={publicUrl} icon="external-link" external>Xem trên site</AdminLinkButton>}
            {!isNew && !cfg.singleton && <AdminButton variant="danger" icon="trash" onClick={remove}>Xoá</AdminButton>}
            <AdminButton variant="primary" icon="save" disabled={saving || loading} onClick={() => save()}>
              {saving ? "Đang lưu..." : dirty ? "Lưu" : "Đã lưu"}
            </AdminButton>
          </>
        }
      />

      <div className="space-y-3 mb-4">
        {error && <Notice tone="error" onClose={() => setError(null)}>{error}</Notice>}
        {success && <Notice tone="success" onClose={() => setSuccess(null)}>{success}</Notice>}
        {dirty && !saving && <p className="text-[0.78rem]" style={{ color: "var(--ink-faint)" }}>Có thay đổi chưa lưu. Nhấn Ctrl/Cmd + S để lưu nhanh.</p>}
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="adm-skeleton h-10" />
          <div className="adm-skeleton h-10" />
          <div className="adm-skeleton" style={{ height: 300 }} />
        </div>
      ) : (
        <div className={sideFields.length ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start" : ""}>
          <div className="space-y-5 min-w-0">
            <Card>
              <div className="space-y-4">{mainFields.filter((f) => !f.key.startsWith("seo_")).map(renderField)}</div>
            </Card>
            {mainFields.some((f) => f.key.startsWith("seo_")) && (
              <Card title="SEO">
                <div className="adm-serp mb-4" aria-label="Xem trước trên Google">
                  <div className="adm-serp-url">nguyenducquang.website{cfg.publicPath ? cfg.publicPath({ ...data, slug: data.slug || "..." }) : ""}</div>
                  <div className="adm-serp-title">{seoTitle || "Tiêu đề bài viết"}</div>
                  <div className="adm-serp-desc">{seoDesc ? (seoDesc.length > 160 ? seoDesc.slice(0, 157) + "..." : seoDesc) : "Mô tả sẽ hiện ở đây."}</div>
                </div>
                <div className="space-y-4">{mainFields.filter((f) => f.key.startsWith("seo_")).map(renderField)}</div>
              </Card>
            )}
          </div>
          {sideFields.length > 0 && (
            <aside className="space-y-5 xl:sticky xl:top-24">
              <Card>
                <div className="space-y-4">{sideFields.map(renderField)}</div>
              </Card>
              {resource === "posts" && !isNew && (
                <Card title="Thống kê">
                  <div className="grid grid-cols-2 gap-3 text-[0.82rem]" style={{ color: "var(--ink-soft)" }}>
                    <div><div className="adm-stat">{Number(data.view_count || 0).toLocaleString("vi-VN")}</div>lượt xem</div>
                    <div><div className="adm-stat">{Number(data.like_count || 0).toLocaleString("vi-VN")}</div>lượt thích</div>
                    <div><div className="adm-stat">{Number(data.read_time || 0)}</div>phút đọc</div>
                  </div>
                </Card>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
