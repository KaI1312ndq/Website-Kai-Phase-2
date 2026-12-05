"use client";

import { useState } from "react";
import Icon from "@/components/icons/Icon";
import ContentField from "./ContentField";
import VideoUpload from "./VideoUpload";
import { api, Badge, Card, Field, Notice, SmallBtn } from "./ui";
import type { AdminAsset, AdminLesson, AdminSection } from "./types";

const TYPE_LABEL: Record<string, string> = { video: "Video", text: "Bài đọc", file: "Tài liệu" };

export default function OutlineEditor({ courseId, sections, assets, reload }: {
  courseId: string;
  sections: AdminSection[];
  assets: AdminAsset[];
  reload: () => void;
}) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [newSection, setNewSection] = useState("");
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const assetById = new Map(assets.map((a) => [a.id, a]));

  async function run(fn: () => Promise<unknown>) {
    setErr("");
    setBusy(true);
    try {
      await fn();
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Có lỗi");
    } finally {
      setBusy(false);
    }
  }

  function reorderPayload(secs: AdminSection[]) {
    return {
      sections: secs.map((s) => s.id),
      lessons: Object.fromEntries(secs.map((s) => [s.id, s.lessons.map((l) => l.id)])),
    };
  }

  function moveSection(i: number, dir: -1 | 1) {
    const a = [...sections];
    const j = i + dir;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    run(() => api(`/api/admin/courses/${courseId}/reorder`, { method: "POST", json: reorderPayload(a) }));
  }

  function moveLesson(si: number, li: number, dir: -1 | 1) {
    const secs = sections.map((s) => ({ ...s, lessons: [...s.lessons] }));
    const ls = secs[si].lessons;
    const j = li + dir;
    if (j >= 0 && j < ls.length) {
      [ls[li], ls[j]] = [ls[j], ls[li]];
    } else {
      // Ra khỏi chương: chuyển sang cuối chương trước / đầu chương sau.
      const target = si + dir;
      if (target < 0 || target >= secs.length) return;
      const [item] = ls.splice(li, 1);
      if (dir === -1) secs[target].lessons.push(item);
      else secs[target].lessons.unshift(item);
    }
    run(() => api(`/api/admin/courses/${courseId}/reorder`, { method: "POST", json: reorderPayload(secs) }));
  }

  return (
    <div className="space-y-5">
      {err && <Notice kind="error">{err}</Notice>}

      {sections.length === 0 && (
        <div className="rounded-xl border px-6 py-10 text-center text-[0.9rem]" style={{ borderColor: "var(--st-08)", color: "var(--ink-mute)" }}>
          Chưa có chương nào. Tạo chương đầu tiên bên dưới.
        </div>
      )}

      {sections.map((s, si) => (
        <SectionBlock
          key={s.id}
          section={s}
          index={si}
          total={sections.length}
          busy={busy}
          sections={sections}
          assetById={assetById}
          openLesson={openLesson}
          setOpenLesson={setOpenLesson}
          moveSection={moveSection}
          moveLesson={moveLesson}
          run={run}
          reload={reload}
        />
      ))}

      <Card title="Thêm chương">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newSection.trim()) return;
            run(async () => {
              await api(`/api/admin/courses/${courseId}/sections`, { method: "POST", json: { title: newSection } });
              setNewSection("");
            });
          }}
        >
          <input className="input-dark flex-1" value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="Ví dụ: Chương 1 - Nền tảng" />
          <button type="submit" disabled={busy} className="btn btn-primary text-[0.85rem] disabled:opacity-60"><Icon name="plus" size={15} /> Thêm chương</button>
        </form>
      </Card>
    </div>
  );
}

function SectionBlock(p: {
  section: AdminSection;
  index: number;
  total: number;
  busy: boolean;
  sections: AdminSection[];
  assetById: Map<string, AdminAsset>;
  openLesson: string | null;
  setOpenLesson: (id: string | null) => void;
  moveSection: (i: number, dir: -1 | 1) => void;
  moveLesson: (si: number, li: number, dir: -1 | 1) => void;
  run: (fn: () => Promise<unknown>) => void;
  reload: () => void;
}) {
  const s = p.section;
  const [title, setTitle] = useState(s.title);
  const [newLesson, setNewLesson] = useState("");
  const [newType, setNewType] = useState<"video" | "text" | "file">("video");
  const isFirstSection = p.index === 0;
  const isLastSection = p.index === p.total - 1;

  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
      <div className="flex items-center gap-2 p-4 flex-wrap" style={{ borderBottom: "1px solid var(--line)" }}>
        <span className="text-[0.72rem] font-bold tabular-nums w-7" style={{ color: "var(--st-50)" }}>{p.index + 1}</span>
        <input
          className="input-dark flex-1 min-w-[200px] font-semibold"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => { if (title.trim() && title !== s.title) p.run(() => api(`/api/admin/courses/sections/${s.id}`, { method: "PATCH", json: { title } })); }}
        />
        <SmallBtn title="Chuyển chương lên" disabled={p.busy || isFirstSection} onClick={() => p.moveSection(p.index, -1)}><Icon name="chevron-up" size={14} /></SmallBtn>
        <SmallBtn title="Chuyển chương xuống" disabled={p.busy || isLastSection} onClick={() => p.moveSection(p.index, 1)}><Icon name="chevron-down" size={14} /></SmallBtn>
        <SmallBtn title="Xoá chương" tone="danger" disabled={p.busy} onClick={() => { if (confirm(`Xoá chương "${s.title}"?`)) p.run(() => api(`/api/admin/courses/sections/${s.id}`, { method: "DELETE" })); }}>
          <Icon name="trash" size={14} />
        </SmallBtn>
      </div>

      <ul>
        {s.lessons.map((l, li) => {
          const asset = l.video_asset_id ? p.assetById.get(l.video_asset_id) || null : null;
          const open = p.openLesson === l.id;
          return (
            <li key={l.id} style={{ borderBottom: "1px solid var(--st-06)" }}>
              <div className="flex items-center gap-2 px-4 py-2.5 flex-wrap">
                <span className="flex-shrink-0" style={{ color: "var(--st-50)" }}>
                  <Icon name={l.type === "video" ? "play" : l.type === "file" ? "download" : "file-text"} size={14} />
                </span>
                <button type="button" onClick={() => p.setOpenLesson(open ? null : l.id)} className="flex-1 min-w-[160px] text-left text-[0.88rem] text-white hover:underline">{l.title}</button>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge tone="gray">{TYPE_LABEL[l.type]}</Badge>
                  {l.is_preview && <Badge tone="green">Xem thử</Badge>}
                  {l.type === "video" && !l.video_asset_id && <Badge tone="amber">Chưa có video</Badge>}
                  {asset && asset.status !== "ready" && <Badge tone={asset.status === "failed" ? "red" : "blue"}>{asset.status === "failed" ? "Video lỗi" : "Đang xử lý"}</Badge>}
                </div>
                <SmallBtn title="Lên" disabled={p.busy || (isFirstSection && li === 0)} onClick={() => p.moveLesson(p.index, li, -1)}><Icon name="chevron-up" size={14} /></SmallBtn>
                <SmallBtn title="Xuống" disabled={p.busy || (isLastSection && li === s.lessons.length - 1)} onClick={() => p.moveLesson(p.index, li, 1)}><Icon name="chevron-down" size={14} /></SmallBtn>
                <SmallBtn title={open ? "Đóng" : "Sửa bài"} tone="primary" onClick={() => p.setOpenLesson(open ? null : l.id)}><Icon name={open ? "x" : "edit"} size={14} /></SmallBtn>
              </div>
              {open && (
                <LessonEditor
                  lesson={l}
                  asset={asset}
                  sections={p.sections}
                  onSaved={p.reload}
                  onDeleted={() => { p.setOpenLesson(null); p.reload(); }}
                />
              )}
            </li>
          );
        })}
      </ul>

      <form
        className="flex gap-2 p-4 flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newLesson.trim()) return;
          p.run(async () => {
            await api("/api/admin/courses/lessons", { method: "POST", json: { section_id: s.id, title: newLesson, type: newType } });
            setNewLesson("");
          });
        }}
      >
        <input className="input-dark flex-1 min-w-[200px]" value={newLesson} onChange={(e) => setNewLesson(e.target.value)} placeholder="Tên bài học mới" />
        <select className="input-dark" value={newType} onChange={(e) => setNewType(e.target.value as "video" | "text" | "file")}>
          <option value="video">Video</option>
          <option value="text">Bài đọc</option>
          <option value="file">Tài liệu</option>
        </select>
        <button type="submit" disabled={p.busy} className="btn btn-ghost text-[0.85rem] disabled:opacity-60"><Icon name="plus" size={15} /> Thêm bài</button>
      </form>
    </div>
  );
}

function LessonEditor({ lesson, asset, sections, onSaved, onDeleted }: {
  lesson: AdminLesson;
  asset: AdminAsset | null;
  sections: AdminSection[];
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [f, setF] = useState({
    title: lesson.title,
    slug: lesson.slug,
    type: lesson.type,
    section_id: lesson.section_id,
    is_preview: lesson.is_preview,
    duration_sec: lesson.duration_sec === null ? "" : String(lesson.duration_sec),
    file_url: lesson.file_url || "",
    content_html: lesson.content_html || "",
  });
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        title: f.title,
        type: f.type,
        is_preview: f.is_preview,
        file_url: f.file_url,
        content_html: f.content_html,
      };
      if (f.slug !== lesson.slug) payload.slug = f.slug;
      if (f.section_id !== lesson.section_id) payload.section_id = f.section_id;
      if (f.type !== "video" || !lesson.video_asset_id) payload.duration_sec = f.duration_sec;
      await api(`/api/admin/courses/lessons/${lesson.id}`, { method: "PATCH", json: payload });
      setMsg({ kind: "ok", text: "Đã lưu bài học" });
      onSaved();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không lưu được" });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Xoá bài "${lesson.title}"? Tiến độ học của học viên ở bài này cũng mất.`)) return;
    try {
      await api(`/api/admin/courses/lessons/${lesson.id}`, { method: "DELETE" });
      onDeleted();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Không xoá được" });
    }
  }

  return (
    <div className="px-4 pb-5 pt-2 space-y-4" style={{ background: "var(--st-03)" }}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Tên bài"><input className="input-dark w-full" value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Slug" hint="Dùng trong link /learn/khoa/slug"><input className="input-dark w-full" value={f.slug} onChange={(e) => set("slug", e.target.value)} /></Field>
        <Field label="Loại bài">
          <select className="input-dark w-full" value={f.type} onChange={(e) => set("type", e.target.value as typeof f.type)}>
            <option value="video">Video</option>
            <option value="text">Bài đọc</option>
            <option value="file">Tài liệu tải về</option>
          </select>
        </Field>
        <Field label="Thuộc chương">
          <select className="input-dark w-full" value={f.section_id} onChange={(e) => set("section_id", e.target.value)}>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </Field>
        {(f.type !== "video" || !lesson.video_asset_id) && (
          <Field label="Thời lượng (giây)" hint="Video tự lấy thời lượng sau khi xử lý">
            <input className="input-dark w-full" inputMode="numeric" value={f.duration_sec} onChange={(e) => set("duration_sec", e.target.value)} />
          </Field>
        )}
        <Field label="Link tài liệu" hint="Google Drive, Sheet... (tuỳ chọn)">
          <input className="input-dark w-full" value={f.file_url} onChange={(e) => set("file_url", e.target.value)} placeholder="https://" />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-[0.86rem] cursor-pointer" style={{ color: "var(--ink-soft)" }}>
        <input type="checkbox" checked={f.is_preview} onChange={(e) => set("is_preview", e.target.checked)} />
        Cho xem thử miễn phí (hiện nút Xem thử trên trang khoá)
      </label>

      {f.type === "video" && <VideoUpload lessonId={lesson.id} asset={asset} onChanged={onSaved} />}

      <ContentField label={f.type === "video" ? "Ghi chú dưới video" : "Nội dung bài"} value={f.content_html} onChange={(v) => set("content_html", v)} rows={f.type === "text" ? 14 : 6} />

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={remove} className="text-[0.8rem] font-semibold inline-flex items-center gap-1" style={{ color: "#ff8a9b" }}><Icon name="trash" size={14} /> Xoá bài</button>
        <button type="button" onClick={save} disabled={saving} className="btn btn-primary text-[0.85rem] disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu bài học"}</button>
      </div>
    </div>
  );
}
