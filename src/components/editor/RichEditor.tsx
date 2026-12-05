"use client";

/**
 * RichEditor - trình soạn thảo kiểu Notion dựa trên TipTap (chỉ extension MIT).
 *
 *   <RichEditor value={json | null} onChange={(json, html, text) => ...} placeholder="..." />
 *
 * - Gõ "/" để mở menu chèn block (heading, list, checklist, quote, callout, bảng, code,
 *   ảnh, video, YouTube, nút CTA, đường kẻ).
 * - Bôi đen chữ để hiện bubble menu (đậm, nghiêng, gạch chân, link, heading...).
 * - Kéo thả / dán ảnh để tự upload (mặc định lên bucket media qua /api/admin/upload).
 * - draftKey: tự lưu nháp vào localStorage, hiện nút khôi phục khi mở lại.
 * HTML trả về trong onChange được render bằng renderContentHtml (giống trang công khai).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Placeholder, CharacterCount } from "@tiptap/extensions";
import { NodeSelection } from "@tiptap/pm/state";
import type { SuggestionProps, SuggestionKeyDownProps } from "@tiptap/suggestion";
import Icon, { type IconName } from "@/components/icons/Icon";
import { getContentExtensions, CALLOUT_VARIANTS, type CalloutVariant } from "@/lib/content/extensions";
import { renderContentHtml, contentToText, type ContentJSON } from "@/lib/content/render";
import { createSlashExtension, type SlashItem, type SlashRenderer } from "./slash";

export type RichEditorProps = {
  value: ContentJSON | null;
  onChange?: (json: ContentJSON, html: string, text: string) => void;
  placeholder?: string;
  /** Khoá localStorage để tự lưu nháp. Bỏ trống = không lưu nháp. */
  draftKey?: string;
  /** Thư mục con khi upload ảnh/video (mặc định "editor") */
  uploadFolder?: string;
  /** Tự xử lý upload (trả về URL công khai). Mặc định POST /api/admin/upload */
  uploadFile?: (file: File, kind: "image" | "video") => Promise<string>;
  minHeight?: number;
  className?: string;
};

const CALLOUT_LABEL: Record<CalloutVariant, string> = {
  info: "Thông tin",
  tip: "Mẹo",
  warning: "Lưu ý",
  danger: "Cảnh báo",
};

const DRAFT_PREFIX = "rich-draft:";

/** Xoá nháp đã lưu (gọi sau khi lưu thành công lên server). */
export function clearEditorDraft(draftKey: string) {
  try {
    localStorage.removeItem(DRAFT_PREFIX + draftKey);
  } catch {
    /* bỏ qua */
  }
}

async function defaultUpload(file: File, kind: "image" | "video", folder: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);
  if (kind === "image") fd.append("kind", "image");
  const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error || "Upload thất bại");
  return data.url as string;
}

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] || null);
    input.click();
  });
}

function isSafeHref(href: string) {
  return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href.trim());
}

function normalizeHref(href: string) {
  const h = href.trim();
  if (!h) return "";
  if (isSafeHref(h)) return h;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(h)) return `https://${h}`;
  return "";
}

type DialogField = { key: string; label: string; placeholder?: string; value?: string; type?: "text" | "select"; options?: { value: string; label: string }[] };
type DialogState = { title: string; fields: DialogField[]; resolve: (v: Record<string, string> | null) => void } | null;

type SlashState = {
  open: boolean;
  items: SlashItem[];
  index: number;
  rect: DOMRect | null;
  command: ((item: SlashItem) => void) | null;
};

export default function RichEditor({
  value,
  onChange,
  placeholder = "Gõ nội dung, hoặc nhấn / để chèn block...",
  draftKey,
  uploadFolder = "editor",
  uploadFile,
  minHeight = 420,
  className = "",
}: RichEditorProps) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ json: ContentJSON; at: number } | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [slash, setSlash] = useState<SlashState>({ open: false, items: [], index: 0, rect: null, command: null });
  const slashRef = useRef(slash);
  slashRef.current = slash;

  const lastEmitted = useRef<ContentJSON | null>(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const emitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Hộp thoại nhập liệu (thay window.prompt) ──
  const ask = useCallback((title: string, fields: DialogField[]) => {
    return new Promise<Record<string, string> | null>((resolve) => setDialog({ title, fields, resolve }));
  }, []);

  const upload = useCallback(
    async (file: File, kind: "image" | "video") => {
      setUploading((n) => n + 1);
      setError(null);
      try {
        return uploadFile ? await uploadFile(file, kind) : await defaultUpload(file, kind, uploadFolder);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload thất bại");
        return null;
      } finally {
        setUploading((n) => n - 1);
      }
    },
    [uploadFile, uploadFolder],
  );
  const uploadRef = useRef(upload);
  uploadRef.current = upload;

  const insertImageFiles = useCallback(async (editor: Editor, files: File[], pos?: number) => {
    for (const file of files) {
      const url = await uploadRef.current(file, "image");
      if (!url) continue;
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const node = { type: "image", attrs: { src: url, alt } };
      if (typeof pos === "number") editor.chain().focus().insertContentAt(pos, node).run();
      else editor.chain().focus().insertContent(node).run();
    }
  }, []);

  // ── Lệnh slash ──
  const slashItems = useMemo<SlashItem[]>(() => {
    const run =
      (fn: (e: Editor) => void) =>
      (editor: Editor, range: { from: number; to: number }) => {
        editor.chain().focus().deleteRange(range).run();
        fn(editor);
      };
    const items: SlashItem[] = [
      { id: "p", title: "Đoạn văn", hint: "Chữ thường", icon: "type", keywords: "paragraph text doan van", run: run((e) => e.chain().focus().setParagraph().run()) },
      { id: "h2", title: "Tiêu đề lớn (H2)", hint: "Mục chính, hiện trong mục lục", icon: "heading-2", keywords: "heading h2 tieu de", run: run((e) => e.chain().focus().toggleHeading({ level: 2 }).run()) },
      { id: "h3", title: "Tiêu đề vừa (H3)", hint: "Mục con", icon: "heading-3", keywords: "heading h3 tieu de", run: run((e) => e.chain().focus().toggleHeading({ level: 3 }).run()) },
      { id: "h4", title: "Tiêu đề nhỏ (H4)", hint: "Mục nhỏ", icon: "heading-4", keywords: "heading h4", run: run((e) => e.chain().focus().toggleHeading({ level: 4 }).run()) },
      { id: "ul", title: "Danh sách chấm", hint: "Gạch đầu dòng", icon: "list", keywords: "bullet list danh sach", run: run((e) => e.chain().focus().toggleBulletList().run()) },
      { id: "ol", title: "Danh sách số", hint: "1, 2, 3", icon: "list-ordered", keywords: "ordered number list danh sach so", run: run((e) => e.chain().focus().toggleOrderedList().run()) },
      { id: "task", title: "Checklist", hint: "Danh sách việc cần làm", icon: "list-checks", keywords: "todo task check", run: run((e) => e.chain().focus().toggleTaskList().run()) },
      { id: "quote", title: "Trích dẫn", hint: "Khối quote", icon: "quote", keywords: "quote blockquote trich dan", run: run((e) => e.chain().focus().toggleBlockquote().run()) },
      ...CALLOUT_VARIANTS.map<SlashItem>((v) => ({
        id: `callout-${v}`,
        title: `Callout: ${CALLOUT_LABEL[v]}`,
        hint: "Hộp nhấn mạnh",
        icon: v === "tip" ? "lightbulb" : v === "info" ? "info" : "alert-triangle",
        keywords: `callout box hop ${v} ${CALLOUT_LABEL[v]}`,
        run: run((e) => {
          if (e.isActive("callout")) e.chain().focus().updateAttributes("callout", { variant: v }).run();
          else e.chain().focus().wrapIn("callout", { variant: v }).run();
        }),
      })),
      { id: "table", title: "Bảng", hint: "Bảng 3x3 có hàng tiêu đề", icon: "table", keywords: "table bang", run: run((e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()) },
      { id: "code", title: "Code", hint: "Khối code", icon: "code", keywords: "code block ma", run: run((e) => e.chain().focus().toggleCodeBlock().run()) },
      {
        id: "image",
        title: "Ảnh",
        hint: "Tải ảnh lên",
        icon: "image",
        keywords: "image anh hinh upload",
        run: run(async (e) => {
          const file = await pickFile("image/*");
          if (file) await insertImageFiles(e, [file]);
        }),
      },
      {
        id: "image-url",
        title: "Ảnh từ URL",
        hint: "Dán đường dẫn ảnh",
        icon: "link",
        keywords: "image url anh link",
        run: run(async (e) => {
          const v = await ask("Chèn ảnh từ URL", [
            { key: "src", label: "URL ảnh", placeholder: "https://..." },
            { key: "alt", label: "Mô tả ảnh (alt)" },
          ]);
          const src = v ? normalizeHref(v.src) : "";
          if (src) e.chain().focus().insertContent({ type: "image", attrs: { src, alt: v?.alt || "" } }).run();
        }),
      },
      {
        id: "youtube",
        title: "YouTube",
        hint: "Nhúng video YouTube",
        icon: "youtube",
        keywords: "youtube video nhung embed",
        run: run(async (e) => {
          const v = await ask("Nhúng YouTube", [{ key: "src", label: "Link YouTube", placeholder: "https://www.youtube.com/watch?v=..." }]);
          if (v?.src && /youtu\.?be/i.test(v.src)) e.chain().focus().setYoutubeVideo({ src: v.src.trim() }).run();
          else if (v) setError("Link YouTube không hợp lệ");
        }),
      },
      {
        id: "video",
        title: "Video (file)",
        hint: "Tải lên mp4/webm hoặc dán URL",
        icon: "video",
        keywords: "video mp4 webm file",
        run: run(async (e) => {
          const v = await ask("Chèn video", [
            { key: "src", label: "URL video (để trống để tải file lên)", placeholder: "https://.../video.mp4" },
            { key: "caption", label: "Chú thích" },
          ]);
          if (!v) return;
          let src = normalizeHref(v.src || "");
          if (!src) {
            const file = await pickFile("video/mp4,video/webm");
            if (!file) return;
            src = (await uploadRef.current(file, "video")) || "";
          }
          if (src) e.chain().focus().insertContent({ type: "video", attrs: { src, caption: v.caption || null } }).run();
        }),
      },
      {
        id: "cta",
        title: "Nút CTA",
        hint: "Nút kêu gọi hành động",
        icon: "pointer",
        keywords: "cta button nut link",
        run: run(async (e) => {
          const v = await ask("Chèn nút CTA", [
            { key: "label", label: "Chữ trên nút", value: "Xem thêm" },
            { key: "href", label: "Link", placeholder: "/shop hoặc https://..." },
            { key: "variant", label: "Kiểu", type: "select", value: "primary", options: [{ value: "primary", label: "Nút chính" }, { value: "secondary", label: "Nút phụ" }] },
          ]);
          const href = v ? normalizeHref(v.href) : "";
          if (v && href) e.chain().focus().insertContent({ type: "ctaButton", attrs: { label: v.label || "Xem thêm", href, variant: v.variant } }).run();
        }),
      },
      { id: "hr", title: "Đường kẻ", hint: "Ngăn cách nội dung", icon: "minus", keywords: "divider hr line duong ke", run: run((e) => e.chain().focus().setHorizontalRule().run()) },
    ];
    return items;
  }, [ask, insertImageFiles]);
  const slashItemsRef = useRef(slashItems);
  slashItemsRef.current = slashItems;

  const slashRenderer = useMemo<SlashRenderer>(
    () => ({
      onStart: (p: SuggestionProps<SlashItem>) =>
        setSlash({ open: true, items: p.items, index: 0, rect: p.clientRect?.() || null, command: (it) => p.command(it) }),
      onUpdate: (p: SuggestionProps<SlashItem>) =>
        setSlash((s) => ({ ...s, open: true, items: p.items, index: Math.min(s.index, Math.max(0, p.items.length - 1)), rect: p.clientRect?.() || s.rect, command: (it) => p.command(it) })),
      onKeyDown: ({ event }: SuggestionKeyDownProps) => {
        const s = slashRef.current;
        if (!s.open) return false;
        if (event.key === "Escape") {
          setSlash((x) => ({ ...x, open: false }));
          return true;
        }
        if (!s.items.length) return false;
        if (event.key === "ArrowDown") {
          setSlash((x) => ({ ...x, index: (x.index + 1) % x.items.length }));
          return true;
        }
        if (event.key === "ArrowUp") {
          setSlash((x) => ({ ...x, index: (x.index - 1 + x.items.length) % x.items.length }));
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          const it = s.items[s.index];
          if (it && s.command) s.command(it);
          return true;
        }
        return false;
      },
      onExit: () => setSlash({ open: false, items: [], index: 0, rect: null, command: null }),
    }),
    [],
  );

  const extensions = useMemo(
    () => [
      ...getContentExtensions(),
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "heading" ? "Tiêu đề" : placeholder),
        includeChildren: false,
      }),
      CharacterCount,
      createSlashExtension(() => slashItemsRef.current, () => slashRenderer),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const emit = useCallback((editor: Editor) => {
    if (emitTimer.current) clearTimeout(emitTimer.current);
    emitTimer.current = setTimeout(() => {
      const json = editor.getJSON() as ContentJSON;
      lastEmitted.current = json;
      onChangeRef.current?.(json, renderContentHtml(json), contentToText(json));
    }, 250);
    if (draftKey) {
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(() => {
        try {
          const at = Date.now();
          localStorage.setItem(DRAFT_PREFIX + draftKey, JSON.stringify({ at, json: editor.getJSON() }));
          setDraftSavedAt(at);
        } catch {
          /* hết dung lượng localStorage */
        }
      }, 1200);
    }
  }, [draftKey]);

  const editor = useEditor({
    extensions,
    content: value || "",
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: "prose-ndq rich-editor-content", spellcheck: "true" },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const ed = editorRef.current;
        if (ed) void insertImageFiles(ed, files, coords?.pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const ed = editorRef.current;
        if (ed) void insertImageFiles(ed, files);
        return true;
      },
    },
    onUpdate: ({ editor }) => emit(editor),
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // Đồng bộ khi value đổi từ bên ngoài (vd tải dữ liệu xong, khôi phục phiên bản)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);

  // Nháp trong localStorage
  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = localStorage.getItem(DRAFT_PREFIX + draftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { at: number; json: ContentJSON };
      if (!parsed?.json || parsed.json.type !== "doc") return;
      if (JSON.stringify(parsed.json) === JSON.stringify(value)) return;
      setDraft(parsed);
    } catch {
      /* bỏ qua */
    }
    // chỉ kiểm tra khi mở editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  useEffect(
    () => () => {
      if (emitTimer.current) clearTimeout(emitTimer.current);
      if (draftTimer.current) clearTimeout(draftTimer.current);
    },
    [],
  );

  // ── Thao tác ──
  const setLink = useCallback(async () => {
    if (!editor) return;
    const prev = (editor.getAttributes("link").href as string) || "";
    const v = await ask(prev ? "Sửa link" : "Thêm link", [{ key: "href", label: "URL", value: prev, placeholder: "https://... hoặc /blog/..." }]);
    if (!v) return;
    const href = normalizeHref(v.href);
    if (!href) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }, [editor, ask]);

  if (!editor) {
    return <div className={`rich-editor ${className}`} style={{ minHeight }} aria-busy="true" />;
  }

  const sel = editor.state.selection;
  const selectedNode = sel instanceof NodeSelection ? sel.node : null;
  const words = (editor.storage as { characterCount?: { words: () => number } }).characterCount?.words() ?? 0;
  const readMin = Math.max(1, Math.round(words / 220));

  const Btn = ({ icon, label, active, onClick, disabled }: { icon: IconName; label: string; active?: boolean; onClick: () => void; disabled?: boolean }) => (
    <button
      type="button"
      className={`re-btn${active ? " is-active" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
    </button>
  );

  return (
    <div className={`rich-editor ${className}`}>
      {draft && (
        <div className="re-banner">
          <span>
            Có bản nháp chưa lưu lúc {new Date(draft.at).toLocaleString("vi-VN")}.
          </span>
          <button
            type="button"
            className="re-link"
            onClick={() => {
              editor.commands.setContent(draft.json, { emitUpdate: true });
              setDraft(null);
            }}
          >
            Khôi phục
          </button>
          <button
            type="button"
            className="re-link re-link-mute"
            onClick={() => {
              if (draftKey) clearEditorDraft(draftKey);
              setDraft(null);
            }}
          >
            Bỏ qua
          </button>
        </div>
      )}

      {/* Thanh công cụ */}
      <div className="re-toolbar" role="toolbar" aria-label="Định dạng">
        <Btn icon="type" label="Đoạn văn" active={editor.isActive("paragraph")} onClick={() => editor.chain().focus().setParagraph().run()} />
        <Btn icon="heading-2" label="Tiêu đề H2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
        <Btn icon="heading-3" label="Tiêu đề H3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
        <span className="re-sep" />
        <Btn icon="bold" label="Đậm (Ctrl+B)" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
        <Btn icon="italic" label="Nghiêng (Ctrl+I)" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
        <Btn icon="underline" label="Gạch chân (Ctrl+U)" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} />
        <Btn icon="strikethrough" label="Gạch ngang" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} />
        <Btn icon="link" label="Link" active={editor.isActive("link")} onClick={setLink} />
        <span className="re-sep" />
        <Btn icon="list" label="Danh sách chấm" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} />
        <Btn icon="list-ordered" label="Danh sách số" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
        <Btn icon="list-checks" label="Checklist" active={editor.isActive("taskList")} onClick={() => editor.chain().focus().toggleTaskList().run()} />
        <Btn icon="quote" label="Trích dẫn" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
        <Btn
          icon="message-square"
          label="Callout"
          active={editor.isActive("callout")}
          onClick={() => (editor.isActive("callout") ? editor.chain().focus().lift("callout").run() : editor.chain().focus().wrapIn("callout", { variant: "info" }).run())}
        />
        <Btn icon="code" label="Khối code" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()} />
        <span className="re-sep" />
        <Btn
          icon="image"
          label="Chèn ảnh"
          onClick={async () => {
            const file = await pickFile("image/*");
            if (file) await insertImageFiles(editor, [file]);
          }}
        />
        <Btn icon="table" label="Chèn bảng" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
        <Btn icon="minus" label="Đường kẻ" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
        <span className="re-sep" />
        <Btn icon="rotate-ccw" label="Hoàn tác (Ctrl+Z)" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} />
        <Btn icon="refresh" label="Làm lại (Ctrl+Shift+Z)" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} />
      </div>

      {/* Thanh ngữ cảnh: ảnh, CTA, video, callout, bảng */}
      {selectedNode?.type.name === "image" && (
        <div className="re-context">
          <span className="re-context-title">Ảnh</span>
          <AttrInput label="Alt" value={selectedNode.attrs.alt || ""} onChange={(v) => editor.chain().updateAttributes("image", { alt: v }).run()} />
          <AttrInput label="Chú thích" value={selectedNode.attrs.caption || ""} onChange={(v) => editor.chain().updateAttributes("image", { caption: v || null }).run()} />
          <AttrInput label="Nguồn" value={selectedNode.attrs.credit || ""} onChange={(v) => editor.chain().updateAttributes("image", { credit: v || null }).run()} />
          <Btn icon="trash" label="Xoá ảnh" onClick={() => editor.chain().focus().deleteSelection().run()} />
        </div>
      )}
      {selectedNode?.type.name === "ctaButton" && (
        <div className="re-context">
          <span className="re-context-title">Nút CTA</span>
          <AttrInput label="Chữ" value={selectedNode.attrs.label || ""} onChange={(v) => editor.chain().updateAttributes("ctaButton", { label: v }).run()} />
          <AttrInput
            label="Link"
            value={selectedNode.attrs.href || ""}
            onChange={(v) => {
              const href = normalizeHref(v);
              if (href) editor.chain().updateAttributes("ctaButton", { href }).run();
            }}
          />
          <select
            className="re-select"
            value={selectedNode.attrs.variant || "primary"}
            onChange={(e) => editor.chain().updateAttributes("ctaButton", { variant: e.target.value }).run()}
          >
            <option value="primary">Nút chính</option>
            <option value="secondary">Nút phụ</option>
          </select>
          <Btn icon="trash" label="Xoá nút" onClick={() => editor.chain().focus().deleteSelection().run()} />
        </div>
      )}
      {selectedNode?.type.name === "video" && (
        <div className="re-context">
          <span className="re-context-title">Video</span>
          <AttrInput label="Chú thích" value={selectedNode.attrs.caption || ""} onChange={(v) => editor.chain().updateAttributes("video", { caption: v || null }).run()} />
          <Btn icon="trash" label="Xoá video" onClick={() => editor.chain().focus().deleteSelection().run()} />
        </div>
      )}
      {selectedNode?.type.name === "youtube" && (
        <div className="re-context">
          <span className="re-context-title">YouTube</span>
          <Btn icon="trash" label="Xoá video" onClick={() => editor.chain().focus().deleteSelection().run()} />
        </div>
      )}
      {!selectedNode && editor.isActive("callout") && (
        <div className="re-context">
          <span className="re-context-title">Callout</span>
          {CALLOUT_VARIANTS.map((v) => (
            <button
              key={v}
              type="button"
              className={`re-chip re-chip-${v}${editor.isActive("callout", { variant: v }) ? " is-active" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().updateAttributes("callout", { variant: v }).run()}
            >
              {CALLOUT_LABEL[v]}
            </button>
          ))}
          <button type="button" className="re-link" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().lift("callout").run()}>
            Bỏ callout
          </button>
        </div>
      )}
      {!selectedNode && editor.isActive("table") && (
        <div className="re-context">
          <span className="re-context-title">Bảng</span>
          {[
            ["+ Hàng", () => editor.chain().focus().addRowAfter().run()],
            ["+ Cột", () => editor.chain().focus().addColumnAfter().run()],
            ["- Hàng", () => editor.chain().focus().deleteRow().run()],
            ["- Cột", () => editor.chain().focus().deleteColumn().run()],
            ["Hàng tiêu đề", () => editor.chain().focus().toggleHeaderRow().run()],
            ["Xoá bảng", () => editor.chain().focus().deleteTable().run()],
          ].map(([label, fn]) => (
            <button key={label as string} type="button" className="re-chip" onMouseDown={(e) => e.preventDefault()} onClick={fn as () => void}>
              {label as string}
            </button>
          ))}
        </div>
      )}

      <BubbleMenu
        editor={editor}
        shouldShow={({ editor: ed, state }) => {
          const { selection } = state;
          if (selection.empty || selection instanceof NodeSelection) return false;
          if (ed.isActive("codeBlock")) return false;
          return ed.isEditable;
        }}
        className="re-bubble"
        style={{ maxWidth: "calc(100vw - 16px)", flexWrap: "wrap" }}
      >
        <Btn icon="bold" label="Đậm" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
        <Btn icon="italic" label="Nghiêng" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
        <Btn icon="underline" label="Gạch chân" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} />
        <Btn icon="strikethrough" label="Gạch ngang" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} />
        <Btn icon="code" label="Code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()} />
        <span className="re-sep" />
        <Btn icon="link" label="Link" active={editor.isActive("link")} onClick={setLink} />
        {editor.isActive("link") && <Btn icon="unlink" label="Bỏ link" onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()} />}
        <span className="re-sep" />
        <Btn icon="heading-2" label="H2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
        <Btn icon="heading-3" label="H3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
      </BubbleMenu>

      <div className="re-body" style={{ minHeight }} onClick={(e) => {
        if (e.target === e.currentTarget) editor.chain().focus("end").run();
      }}>
        <EditorContent editor={editor} />
      </div>

      <div className="re-footer">
        <span>{words.toLocaleString("vi-VN")} chữ</span>
        <span>~{readMin} phút đọc</span>
        {uploading > 0 && <span className="re-uploading">Đang tải lên {uploading} file...</span>}
        {draftKey && draftSavedAt && <span className="re-mute">Đã lưu nháp trên máy lúc {new Date(draftSavedAt).toLocaleTimeString("vi-VN")}</span>}
        <span className="re-mute re-hint">Gõ / để chèn block</span>
      </div>
      {error && (
        <div className="re-error" role="alert">
          {error}
          <button type="button" className="re-link" onClick={() => setError(null)}>
            Đóng
          </button>
        </div>
      )}

      {/* Menu slash */}
      {slash.open && slash.rect && (
        <div
          className="re-slash"
          style={{
            position: "fixed",
            left: Math.max(8, Math.min(slash.rect.left, (typeof window !== "undefined" ? window.innerWidth : 1200) - 300)),
            top: slash.rect.bottom + 6 + 340 > (typeof window !== "undefined" ? window.innerHeight : 900) ? Math.max(8, slash.rect.top - 346) : slash.rect.bottom + 6,
          }}
          role="listbox"
        >
          {slash.items.length === 0 && <div className="re-slash-empty">Không có lệnh phù hợp</div>}
          {slash.items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              role="option"
              aria-selected={i === slash.index}
              className={`re-slash-item${i === slash.index ? " is-active" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setSlash((s) => ({ ...s, index: i }))}
              onClick={() => slash.command?.(it)}
              ref={(el) => {
                if (el && i === slash.index) el.scrollIntoView({ block: "nearest" });
              }}
            >
              <span className="re-slash-icon">
                <Icon name={it.icon} size={16} />
              </span>
              <span className="re-slash-text">
                <span className="re-slash-title">{it.title}</span>
                <span className="re-slash-hint">{it.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {dialog && <PromptDialog state={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

function AttrInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="re-attr">
      <span>{label}</span>
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== value && onChange(v)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onChange(v);
          }
        }}
      />
    </label>
  );
}

function PromptDialog({ state, onClose }: { state: NonNullable<DialogState>; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(state.fields.map((f) => [f.key, f.value ?? (f.options?.[0]?.value || "")])),
  );
  const done = (v: Record<string, string> | null) => {
    state.resolve(v);
    onClose();
  };
  return (
    <div className="re-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && done(null)}>
      <form
        className="re-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={state.title}
        onSubmit={(e) => {
          e.preventDefault();
          done(values);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") done(null);
        }}
      >
        <div className="re-dialog-title">{state.title}</div>
        {state.fields.map((f, i) => (
          <label key={f.key} className="re-dialog-field">
            <span>{f.label}</span>
            {f.type === "select" ? (
              <select value={values[f.key]} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                autoFocus={i === 0}
                value={values[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
              />
            )}
          </label>
        ))}
        <div className="re-dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={() => done(null)}>
            Huỷ
          </button>
          <button type="submit" className="btn btn-primary">
            Xong
          </button>
        </div>
      </form>
    </div>
  );
}
