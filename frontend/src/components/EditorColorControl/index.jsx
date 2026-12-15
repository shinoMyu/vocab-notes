import { useEffect, useRef, useState } from "react";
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

function EditorColorControl({ editor }) {
  const rootRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);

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

  const currentColor = editor.getAttributes("textStyle").color ?? null;

  function applyColor(value) {
    if (value) {
      editor.chain().focus().setColor(value).run();
    } else {
      editor.chain().focus().unsetColor().run();
    }

    setIsOpen(false);
  }

  return (
    <div className="editor-color-control" ref={rootRef}>
      <button
        type="button"
        className={`editor-color-trigger ${currentColor ? "is-active" : ""}`}
        title="文字顏色"
        aria-label="文字顏色"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((previous) => !previous)}
      >
        <Palette size={17} strokeWidth={1.8} />
      </button>

      {isOpen && (
        <div className="editor-color-popover" role="group" aria-label="文字顏色">
          {COLOR_OPTIONS.map((option) => {
            const isActive = option.value
              ? currentColor?.toLowerCase() === option.value.toLowerCase()
              : !currentColor;

            return (
              <button
                key={option.label}
                type="button"
                className={`editor-color-swatch ${isActive ? "is-active" : ""}`}
                title={option.label}
                aria-label={option.label}
                aria-pressed={isActive}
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
