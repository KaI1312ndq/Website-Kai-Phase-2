/**
 * Bộ extension TipTap dùng chung cho editor (client) và renderer (server).
 * KHÔNG import React ở đây - file này chạy được trong server component, route handler và script node.
 *
 * Chỉ dùng extension MIT miễn phí của TipTap + node tự viết (callout, CTA, video, ảnh có chú thích).
 */
import { Node, mergeAttributes, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Heading from "@tiptap/extension-heading";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Youtube from "@tiptap/extension-youtube";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";

export const CALLOUT_VARIANTS = ["info", "tip", "warning", "danger"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

/** Heading có thuộc tính id (anchor cho mục lục). id được tính lại khi lưu/render. */
export const HeadingWithId = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("id"),
        renderHTML: (attrs) => (attrs.id ? { id: attrs.id } : {}),
      },
    };
  },
}).configure({ levels: [2, 3, 4] });

/** Link: link ngoài mở tab mới, link nội bộ giữ nguyên tab. */
export const SmartLink = Link.extend({
  renderHTML({ HTMLAttributes }) {
    const href = String(HTMLAttributes.href || "");
    const external = /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?nguyenducquang\.website/i.test(href);
    const attrs: Record<string, any> = { ...HTMLAttributes, href };
    if (external) {
      attrs.target = "_blank";
      attrs.rel = "noopener noreferrer";
    } else {
      delete attrs.target;
      delete attrs.rel;
    }
    return ["a", attrs, 0];
  },
}).configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: "https",
  protocols: ["http", "https", "mailto", "tel"],
  HTMLAttributes: { target: null, rel: null, class: null },
});

/** Ảnh block có chú thích + credit, render thành <figure>. */
export const FigureImage = Image.extend({
  inline: false,
  group: "block",
  draggable: true,
  addAttributes() {
    return {
      ...this.parent?.(),
      caption: { default: null },
      credit: { default: null },
    };
  },
  parseHTML() {
    return [
      {
        tag: "figure.rc-figure",
        getAttrs: (el) => {
          const node = el as HTMLElement;
          const img = node.querySelector("img");
          if (!img) return false;
          return {
            src: img.getAttribute("src"),
            alt: img.getAttribute("alt"),
            title: img.getAttribute("title"),
            width: img.getAttribute("width"),
            height: img.getAttribute("height"),
            caption: node.querySelector(".rc-caption")?.textContent || null,
            credit: node.querySelector(".rc-credit")?.textContent || null,
          };
        },
      },
      { tag: "img[src]" },
    ];
  },
  renderHTML({ node }) {
    const { src, alt, title, width, height, caption, credit } = node.attrs as Record<string, any>;
    const img: any = [
      "img",
      {
        src,
        alt: alt || "",
        ...(title ? { title } : {}),
        ...(width ? { width } : {}),
        ...(height ? { height } : {}),
        loading: "lazy",
        decoding: "async",
      },
    ];
    if (!caption && !credit) return ["figure", { class: "rc-figure" }, img];
    const cap: any[] = ["figcaption", {}];
    if (caption) cap.push(["span", { class: "rc-caption" }, String(caption)]);
    if (credit) cap.push(["span", { class: "rc-credit" }, String(credit)]);
    return ["figure", { class: "rc-figure" }, img, cap];
  },
}).configure({ allowBase64: false });

/** Hộp callout (info / tip / warning / danger), chứa block con. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => el.getAttribute("data-callout") || "info",
        renderHTML: (attrs) => ({ "data-callout": attrs.variant }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const v = CALLOUT_VARIANTS.includes(HTMLAttributes["data-callout"]) ? HTMLAttributes["data-callout"] : "info";
    return ["div", mergeAttributes(HTMLAttributes, { class: `rc-callout rc-callout-${v}`, "data-callout": v }), 0];
  },
});

/** Nút CTA (link dạng nút). */
export const CtaButton = Node.create({
  name: "ctaButton",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      label: { default: "Xem thêm" },
      href: { default: "/" },
      variant: { default: "primary" },
    };
  },
  parseHTML() {
    return [
      {
        tag: "p.rc-cta",
        getAttrs: (el) => {
          const a = (el as HTMLElement).querySelector("a");
          if (!a) return false;
          return {
            label: a.textContent || "Xem thêm",
            href: a.getAttribute("href") || "/",
            variant: a.classList.contains("btn-ghost") ? "secondary" : "primary",
          };
        },
      },
    ];
  },
  renderHTML({ node }) {
    const { label, href, variant } = node.attrs as Record<string, any>;
    const external = /^https?:\/\//i.test(String(href)) && !/nguyenducquang\.website/i.test(String(href));
    return [
      "p",
      { class: "rc-cta" },
      [
        "a",
        {
          href,
          class: variant === "secondary" ? "btn btn-ghost" : "btn btn-primary",
          ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}),
        },
        String(label || "Xem thêm"),
      ],
    ];
  },
});

/** Video file (mp4/webm) theo URL. YouTube dùng extension Youtube riêng. */
export const VideoEmbed = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      poster: { default: null },
      caption: { default: null },
    };
  },
  parseHTML() {
    return [
      {
        tag: "figure.rc-video",
        getAttrs: (el) => {
          const v = (el as HTMLElement).querySelector("video");
          if (!v) return false;
          return {
            src: v.getAttribute("src"),
            poster: v.getAttribute("poster"),
            caption: (el as HTMLElement).querySelector("figcaption")?.textContent || null,
          };
        },
      },
      { tag: "video[src]", getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute("src") }) },
    ];
  },
  renderHTML({ node }) {
    const { src, poster, caption } = node.attrs as Record<string, any>;
    const video: any = ["video", { src, ...(poster ? { poster } : {}), controls: "true", preload: "metadata", playsinline: "true" }];
    return caption
      ? ["figure", { class: "rc-video" }, video, ["figcaption", {}, String(caption)]]
      : ["figure", { class: "rc-video" }, video];
  },
});

/**
 * Danh sách extension dùng chung (schema + render). Editor thêm Placeholder, CharacterCount, slash menu... ở client.
 */
export function getContentExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: false,
      link: false,
      codeBlock: { HTMLAttributes: { class: "rc-code" } },
      horizontalRule: { HTMLAttributes: { class: "rc-hr" } },
    }),
    HeadingWithId,
    SmartLink,
    FigureImage,
    Youtube.configure({
      nocookie: true,
      modestBranding: true,
      width: 640,
      height: 360,
      HTMLAttributes: { class: "rc-youtube" },
    }),
    VideoEmbed,
    TaskList.configure({ HTMLAttributes: { class: "rc-tasks" } }),
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false, HTMLAttributes: { class: "rc-table" } }),
    TableRow,
    TableHeader,
    TableCell,
    Callout,
    CtaButton,
  ];
}
