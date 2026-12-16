import { useEffect, useState } from "react";
import { Color } from "@tiptap/extension-color";
import Placeholder from "@tiptap/extension-placeholder";
import { TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Trash2 } from "lucide-react";

import EditorToolbar from "./EditorToolbar";
import { formatUpdatedAt } from "../../utils/noteUtils";

import "./note-editor.css";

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

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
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
    onUpdate: ({ editor: instance }) => {
      onChange({ content: instance.getHTML() });
    },
  });

  useEffect(() => {
    if (editor && editor.isEditable !== isEditing) {
      editor.setEditable(isEditing, false);
    }
  }, [editor, isEditing]);

  return (
    <div className="note-editor">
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

      <EditorContent editor={editor} />

      {children}
    </div>
  );
}

export default NoteEditor;
