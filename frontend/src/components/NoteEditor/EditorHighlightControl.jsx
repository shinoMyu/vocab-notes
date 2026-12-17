import { useEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { Highlighter } from "lucide-react";

import "./editor-highlight-control.css";

const HIGHLIGHT_COLORS = [
  { label: "黃色", value: "#fbf0a8" },
  { label: "綠色", value: "#cdeccb" },
  { label: "藍色", value: "#cfe2f7" },
  { label: "粉色", value: "#f9d6e2" },
  { label: "橘色", value: "#fbe0c0" },
  { label: "紫色", value: "#e4daf5" },
];

function normalizeColor(color) {
  if (!color) return null;

  const value = color.trim().toLowerCase();
  const match = value.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/
  );

  if (!match) return value;

  return `#${match
    .slice(1, 4)
    .map((channel) => Math.round(Number(channel)).toString(16).padStart(2, "0"))
    .join("")}`;
}

function EditorHighlightControl({ editor }) {
  const rootRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const currentColor = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? (current.getAttributes("highlight").color ?? null)
        : null,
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

  function buildChain() {
    const chain = editor.chain().focus();

    // 游標落在已螢光的文字內時，先把範圍擴到整段螢光，否則只會改到之後輸入的文字
    if (editor.state.selection.empty && currentColor) {
      chain.extendMarkRange("highlight");
    }

    return chain;
  }

  function applyColor(value) {
    // 再點一次同色＝取消標記，維持跟其他格式按鈕一致的切換行為
    if (currentColor && normalizeColor(currentColor) === value) {
      buildChain().unsetHighlight().run();
    } else {
      buildChain().setHighlight({ color: value }).run();
    }

    setIsOpen(false);
  }

  function clearHighlight() {
    buildChain().unsetHighlight().run();
    setIsOpen(false);
  }

  return (
    <div
      className="editor-highlight-control"
      ref={rootRef}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className={`note-toolbar-button ${currentColor ? "is-active" : ""}`}
        title="螢光標記"
        aria-label="螢光標記"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((previous) => !previous)}
      >
        <Highlighter size={17} strokeWidth={1.8} />
      </button>

      {isOpen && (
        <div
          className="editor-highlight-popover"
          role="menu"
          aria-label="螢光顏色"
        >
          {HIGHLIGHT_COLORS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className={`editor-highlight-swatch ${
                normalizeColor(currentColor) === option.value ? "is-active" : ""
              }`}
              title={option.label}
              aria-label={option.label}
              style={{ background: option.value }}
              onClick={() => applyColor(option.value)}
            />
          ))}

          <button
            type="button"
            role="menuitem"
            className="editor-highlight-clear"
            onClick={clearHighlight}
          >
            清除
          </button>
        </div>
      )}
    </div>
  );
}

export default EditorHighlightControl;
