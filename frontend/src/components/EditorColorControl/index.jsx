import { useEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { Palette } from "lucide-react";

import "./editor-color-control.css";

const COLOR_OPTIONS = [
  { label: "預設", value: null },
  { label: "灰色", value: "#6b7684" },
  { label: "紅棕色", value: "#b4534b" },
  { label: "橘棕色", value: "#b06a2c" },
  { label: "赭黃色", value: "#9a7b1f" },
  { label: "綠色", value: "#3f7a52" },
  { label: "藍色", value: "#3a6ea5" },
  { label: "紫色", value: "#7a5aa6" },
  { label: "粉色", value: "#b0577f" },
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

function EditorColorControl({ editor }) {
  const rootRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const currentColor = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current ? (current.getAttributes("textStyle").color ?? null) : null,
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

  function applyColor(value) {
    if (value) {
      editor.chain().focus().setColor(value).run();
    } else {
      editor.chain().focus().unsetColor().run();
    }

    setIsOpen(false);
  }

  return (
    <div
      className="editor-color-control"
      ref={rootRef}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className={`editor-color-trigger ${currentColor ? "is-active" : ""}`}
        title="文字顏色"
        aria-label="文字顏色"
        onClick={() => setIsOpen((previous) => !previous)}
      >
        <Palette size={17} strokeWidth={1.8} />
      </button>

      {isOpen && (
        <div className="editor-color-popover">
          {COLOR_OPTIONS.map((option) => {
            const isActive = option.value
              ? normalizeColor(currentColor) === normalizeColor(option.value)
              : !currentColor;

            return (
              <button
                key={option.label}
                type="button"
                className={`editor-color-swatch ${isActive ? "is-active" : ""}`}
                title={option.label}
                aria-label={option.label}
                onClick={() => applyColor(option.value)}
              >
                {option.value ? (
                  <span
                    className="editor-color-dot"
                    style={{ background: option.value }}
                  />
                ) : (
                  <span className="editor-color-default">A</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default EditorColorControl;
