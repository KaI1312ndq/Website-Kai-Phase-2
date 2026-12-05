/**
 * Điểm import chung cho editor:
 *   import { RichEditor, renderContentHtml } from "@/components/editor";
 * renderContentHtml chạy được ở server (route handler, server component) lẫn client.
 */
export { default as RichEditor, clearEditorDraft, type RichEditorProps } from "./RichEditor";
export { renderContentHtml, prepareContent, contentToText, extractHeadings, type ContentJSON } from "@/lib/content/render";
