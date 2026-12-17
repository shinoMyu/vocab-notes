import { useEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { Table } from "lucide-react";

import "./editor-table-control.css";

const TABLE_ACTIONS = [
  { label: "上方插入列", run: (editor) => editor.chain().focus().addRowBefore().run() },
  { label: "下方插入列", run: (editor) => editor.chain().focus().addRowAfter().run() },
  { label: "左側插入欄", run: (editor) => editor.chain().focus().addColumnBefore().run() },
  { label: "右側插入欄", run: (editor) => editor.chain().focus().addColumnAfter().run() },
  { label: "刪除列", run: (editor) => editor.chain().focus().deleteRow().run() },
  { label: "刪除欄", run: (editor) => editor.chain().focus().deleteColumn().run() },
  { label: "切換表頭列", run: (editor) => editor.chain().focus().toggleHeaderRow().run() },
  {
    label: "刪除表格",
    danger: true,
    run: (editor) => editor.chain().focus().deleteTable().run(),
  },
];

function EditorTableControl({ editor }) {
  const rootRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const isInTable = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current ? current.isActive("table") : false,
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  if (!editor) return null;

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setIsOpen(false);
    }
  }

  function insertTable() {
    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run();
    setIsOpen(false);
  }

  function runAction(action) {
    action.run(editor);
    setIsOpen(false);
  }

  return (
    <div className="editor-table-control" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className={`note-toolbar-button ${isInTable || isOpen ? "is-active" : ""}`}
        title="表格"
        aria-label="表格"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((previous) => !previous)}
      >
        <Table size={17} strokeWidth={1.8} />
      </button>

      {isOpen && (
        <div className="editor-table-popover" role="menu" aria-label="表格操作">
          {isInTable ? (
            TABLE_ACTIONS.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                className={`editor-table-action ${action.danger ? "is-danger" : ""}`}
                onClick={() => runAction(action)}
              >
                {action.label}
              </button>
            ))
          ) : (
            <button
              type="button"
              role="menuitem"
              className="editor-table-action"
              onClick={insertTable}
            >
              插入 3×3 表格
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default EditorTableControl;
