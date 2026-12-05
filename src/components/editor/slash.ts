import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion, { type SuggestionProps, type SuggestionKeyDownProps } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import type { IconName } from "@/components/icons/Icon";

export type SlashItem = {
  id: string;
  title: string;
  hint: string;
  icon: IconName;
  keywords: string;
  run: (editor: Editor, range: Range) => void;
};

export type SlashRenderer = {
  onStart: (p: SuggestionProps<SlashItem>) => void;
  onUpdate: (p: SuggestionProps<SlashItem>) => void;
  onKeyDown: (p: SuggestionKeyDownProps) => boolean;
  onExit: () => void;
};

export const SlashPluginKey = new PluginKey("slashCommand");

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/**
 * Menu "/" kiểu Notion. Danh sách lệnh + cách hiển thị do RichEditor truyền vào.
 */
export function createSlashExtension(getItems: () => SlashItem[], getRenderer: () => SlashRenderer) {
  return Extension.create({
    name: "slashCommand",
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          pluginKey: SlashPluginKey,
          editor: this.editor,
          char: "/",
          startOfLine: false,
          allowSpaces: false,
          allow: ({ state, range }) => {
            const $from = state.doc.resolve(range.from);
            const parent = $from.parent;
            // Không mở trong code block / ô bảng tiêu đề vẫn cho phép
            return parent.type.name !== "codeBlock";
          },
          items: ({ query }) => {
            const q = norm(query.trim());
            const all = getItems();
            if (!q) return all;
            return all.filter((it) => norm(`${it.title} ${it.keywords}`).includes(q)).slice(0, 20);
          },
          command: ({ editor, range, props }) => {
            props.run(editor, range);
          },
          render: () => ({
            onStart: (p) => getRenderer().onStart(p),
            onUpdate: (p) => getRenderer().onUpdate(p),
            onKeyDown: (p) => getRenderer().onKeyDown(p),
            onExit: () => getRenderer().onExit(),
          }),
        }),
      ];
    },
  });
}
