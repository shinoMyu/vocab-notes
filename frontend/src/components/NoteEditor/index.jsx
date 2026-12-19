import { useEffect, useState } from "react";
import { Color } from "@tiptap/extension-color";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, ChevronDown, GripVertical, Trash2 } from "lucide-react";
import { common, createLowlight } from "lowlight";
import { useNavigate } from "react-router-dom";

import EditorToolbar from "./EditorToolbar";
import CodeBlockTab from "./extensions/codeBlockTab";
import FoldBlock from "./extensions/foldBlock";
import HeadingFold from "./extensions/headingFold";
import NoteCallout from "./extensions/noteCallout";
import NoteColumns, { NoteColumn } from "./extensions/noteColumns";
import NoteImage from "./extensions/noteImage";
import ParagraphIndent from "./extensions/paragraphIndent";
import { formatUpdatedAt } from "../../utils/noteUtils";

import "./note-editor.css";

const lowlight = createLowlight(common);

function NoteEditor({
  draft,
  mode,
  isEditing = true,
  isDirty,
  isSaving = false,
  onChange,
  onSave,
  onDelete,
  onEdit,
  onCancel,
  onBack,
  backLabel,
  titleLabel,
  titlePlaceholder,
  contentPlaceholder,
  proseLabel,
  meta,
  children,
}) {
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const navigate = useNavigate();

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3] },
        link: {
          // 點連結的行為由下方 handleContentClick 統一處理（編輯中不跳轉、站內走 router）
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
          isAllowedUri: (url, { defaultValidate }) =>
            url.startsWith("/") || url.startsWith("#") || defaultValidate(url),
        },
      }),
      CodeBlockTab,
      CodeBlockLowlight.configure({ lowlight }),
      ParagraphIndent,
      HeadingFold,
      FoldBlock,
      NoteImage,
      NoteCallout,
      NoteColumns,
      NoteColumn,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true } }),
      Placeholder.configure({
        placeholder: contentPlaceholder,
      }),
    ],
    content: draft.content,
    editable: isEditing,
    editorProps: {
      attributes: {
        class: "note-prose",
        "aria-label": proseLabel,
        spellcheck: "false",
      },
    },
    onUpdate: ({ editor: instance, transaction }) => {
      if (!transaction?.docChanged) return;

      // 檢視模式點折疊只改變閱讀狀態，不應該把筆記標成已修改
      if (!instance.isEditable) return;

      onChange({ content: instance.getHTML() });
    },
  });

  useEffect(() => {
    if (editor && editor.isEditable !== isEditing) {
      editor.setEditable(isEditing);
    }
  }, [editor, isEditing]);

  // 目錄：從文件中的標題節點即時產生，標題一改目錄就跟著更新
  const headings = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return [];

      const result = [];

      current.state.doc.descendants((node) => {
        if (node.type.name === "heading") {
          result.push({
            level: node.attrs.level,
            text: node.textContent.trim(),
          });
        }

        return true;
      });

      return result;
    },
  });

  function scrollToHeading(index) {
    const elements = editor?.view.dom.querySelectorAll("h1, h2, h3, h4, h5, h6");
    const target = elements?.[index];

    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // 站內連結（/grammar/12 這種）改用 router 跳轉，避免整頁重新載入；
  // 編輯模式下點連結只放游標，避免打字途中被帶走
  function handleContentClick(event) {
    const anchor = event.target.closest?.("a");

    if (!anchor) return;

    const href = anchor.getAttribute("href");

    if (!href) return;

    if (isEditing) {
      event.preventDefault();
      return;
    }

    if (href.startsWith("/")) {
      event.preventDefault();
      navigate(href);
    }
  }

  return (
    <div className="note-editor" onClick={handleContentClick}>
      <div className="note-editor-top">
        <div className="note-editor-top-left">
          <button type="button" className="note-back-button" onClick={onBack}>
            <ArrowLeft size={16} strokeWidth={1.9} />
            {backLabel}
          </button>

          <span className="note-editor-top-divider" aria-hidden="true" />

          <span className={`note-editor-status ${isDirty ? "is-dirty" : ""}`}>
            {mode === "create"
              ? "新筆記"
              : isDirty
                ? "尚未儲存"
                : `已儲存 · ${formatUpdatedAt(draft.updatedAt)}`}
          </span>
        </div>

        <div className="note-editor-actions">
          {isEditing ? (
            <>
              {mode === "note" && (
                <button
                  type="button"
                  className="note-button-secondary"
                  onClick={onCancel}
                >
                  取消
                </button>
              )}

              <button
                type="button"
                className="note-button-primary"
                disabled={!isDirty || isSaving}
                onClick={onSave}
              >
                {isSaving
                  ? "儲存中…"
                  : mode === "create"
                    ? "建立筆記"
                    : "儲存"}
              </button>
            </>
          ) : isDeleteConfirmOpen ? (
            <div className="note-delete-confirm">
              <span>確定刪除？</span>

              <button
                type="button"
                className="note-button-danger"
                disabled={isSaving}
                onClick={onDelete}
              >
                刪除
              </button>

              <button
                type="button"
                className="note-button-secondary"
                onClick={() => setIsDeleteConfirmOpen(false)}
              >
                取消
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="note-icon-text-button"
                onClick={() => setIsDeleteConfirmOpen(true)}
              >
                <Trash2 size={15} strokeWidth={1.8} />
                刪除
              </button>

              <button
                type="button"
                className="note-button-primary"
                onClick={onEdit}
              >
                編輯
              </button>
            </>
          )}
        </div>
      </div>

      {isEditing ? (
        <input
          className="note-title-input"
          type="text"
          value={draft.title}
          placeholder={titlePlaceholder}
          aria-label={titleLabel}
          autoFocus={mode === "create"}
          spellCheck={false}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      ) : (
        <h1 className="note-title-view">{draft.title}</h1>
      )}

      {meta}

      {isEditing && <EditorToolbar editor={editor} />}

      {headings && headings.length > 0 && (
        <details className="note-outline">
          <summary className="note-outline-summary">
            <ChevronDown
              size={15}
              strokeWidth={2}
              className="note-outline-caret"
              aria-hidden="true"
            />
            <span>目錄</span>
            <span className="note-outline-count">{headings.length}</span>
          </summary>

          <ol className="note-outline-list">
            {headings.map((heading, index) => (
              <li
                key={`${index}-${heading.level}`}
                className={`note-outline-item level-${heading.level}`}
              >
                <button
                  type="button"
                  className="note-outline-link"
                  onClick={() => scrollToHeading(index)}
                >
                  {heading.text || "（空白標題）"}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}

      <EditorContent editor={editor} />

      {isEditing && editor && (
        <DragHandle editor={editor} className="note-drag-handle">
          <GripVertical size={16} strokeWidth={1.9} aria-hidden="true" />
        </DragHandle>
      )}

      {children}
    </div>
  );
}

export default NoteEditor;
