import { useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronsDownUp,
  Code,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Undo2,
} from "lucide-react";

import EditorColorControl from "../EditorColorControl";
import EditorHighlightControl from "./EditorHighlightControl";
import EditorLinkControl from "./EditorLinkControl";
import EditorTableControl from "./EditorTableControl";

const TOOL_GROUPS = [
  [
    {
      label: "粗體",
      icon: Bold,
      isActive: (editor) => editor.isActive("bold"),
      run: (editor) => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "斜體",
      icon: Italic,
      isActive: (editor) => editor.isActive("italic"),
      run: (editor) => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "刪除線",
      icon: Strikethrough,
      isActive: (editor) => editor.isActive("strike"),
      run: (editor) => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: "行內程式碼",
      icon: Code,
      isActive: (editor) => editor.isActive("code"),
      run: (editor) => editor.chain().focus().toggleCode().run(),
    },
  ],
  [
    {
      label: "標題 2",
      icon: Heading2,
      isActive: (editor) => editor.isActive("heading", { level: 2 }),
      run: (editor) =>
        editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "標題 3",
      icon: Heading3,
      isActive: (editor) => editor.isActive("heading", { level: 3 }),
      run: (editor) =>
        editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "靠左對齊",
      icon: AlignLeft,
      isActive: (editor) =>
        !editor.isActive({ textAlign: "center" }) &&
        !editor.isActive({ textAlign: "right" }),
      run: (editor) => editor.chain().focus().setTextAlign("left").run(),
    },
    {
      label: "置中對齊",
      icon: AlignCenter,
      isActive: (editor) => editor.isActive({ textAlign: "center" }),
      run: (editor) => editor.chain().focus().setTextAlign("center").run(),
    },
    {
      label: "靠右對齊",
      icon: AlignRight,
      isActive: (editor) => editor.isActive({ textAlign: "right" }),
      run: (editor) => editor.chain().focus().setTextAlign("right").run(),
    },
  ],
  [
    {
      label: "項目符號清單",
      icon: List,
      isActive: (editor) => editor.isActive("bulletList"),
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "編號清單",
      icon: ListOrdered,
      isActive: (editor) => editor.isActive("orderedList"),
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "折疊區塊",
      icon: ChevronsDownUp,
      isActive: (editor) => editor.isActive("foldBlock"),
      run: (editor) =>
        editor.isActive("foldBlock")
          ? editor.chain().focus().lift("foldBlock").run()
          : editor.chain().focus().wrapIn("foldBlock").run(),
    },
    {
      label: "引用",
      icon: Quote,
      isActive: (editor) => editor.isActive("blockquote"),
      run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "程式碼區塊",
      icon: SquareCode,
      isActive: (editor) => editor.isActive("codeBlock"),
      run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
    },
  ],
  [
    {
      label: "復原",
      icon: Undo2,
      can: (editor) => editor.can().chain().focus().undo().run(),
      run: (editor) => editor.chain().focus().undo().run(),
    },
    {
      label: "重做",
      icon: Redo2,
      can: (editor) => editor.can().chain().focus().redo().run(),
      run: (editor) => editor.chain().focus().redo().run(),
    },
  ],
];

function EditorToolbar({ editor, variant = "note" }) {
  const toolbarState = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;

      const state = {};

      for (const group of TOOL_GROUPS) {
        for (const action of group) {
          state[action.label] = {
            isActive: action.isActive ? action.isActive(current) : null,
            canRun: action.can ? action.can(current) : true,
          };
        }
      }

      return state;
    },
  });

  if (!editor || !toolbarState) return null;

  return (
    <div className={`${variant}-toolbar`} role="toolbar" aria-label="筆記編輯工具">
      {TOOL_GROUPS.map((group, groupIndex) => (
        <div className={`${variant}-toolbar-group`} key={groupIndex}>
          {group.map((action) => {
            const Icon = action.icon;
            const isActive = toolbarState[action.label]?.isActive;
            const canRun = toolbarState[action.label]?.canRun ?? true;

            return (
              <button
                key={action.label}
                type="button"
                className={`${variant}-toolbar-button ${isActive ? "is-active" : ""}`}
                title={action.label}
                aria-label={action.label}
                aria-pressed={action.isActive ? isActive : undefined}
                disabled={!canRun}
                onClick={() => action.run(editor)}
              >
                <Icon size={17} strokeWidth={1.8} />
              </button>
            );
          })}

          {groupIndex === 0 && (
            <>
              <EditorColorControl editor={editor} />
              <EditorHighlightControl editor={editor} />
              <EditorLinkControl editor={editor} />
            </>
          )}

          {groupIndex === 2 && <EditorTableControl editor={editor} />}

          {groupIndex < TOOL_GROUPS.length - 1 && (
            <span className={`${variant}-toolbar-divider`} aria-hidden="true" />
          )}
        </div>
      ))}
    </div>
  );
}

export default EditorToolbar;
