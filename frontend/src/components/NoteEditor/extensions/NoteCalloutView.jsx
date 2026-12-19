import { useEffect, useRef, useState } from "react";
import {
  NodeViewContent,
  NodeViewWrapper,
  useEditorState,
} from "@tiptap/react";

const ICON_OPTIONS = [
  "📌",
  "💡",
  "⚠️",
  "❗",
  "✅",
  "❌",
  "ℹ️",
  "📝",
  "📖",
  "🔍",
  "⭐",
  "🔥",
  "🎯",
  "📎",
  "🧩",
  "🚀",
  "🛠️",
  "❓",
  "💬",
  "📣",
  "🧠",
  "📋",
  "🔗",
  "⏰",
];

function NoteCalloutView({ node, editor, updateAttributes }) {
  const { icon, color } = node.attrs;
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const editable = useEditorState({
    editor,
    selector: ({ editor: current }) => current?.isEditable ?? false,
  });

  useEffect(() => {
    if (!isOpen || !editable) return undefined;

    function handleMouseDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, editable]);

  return (
    <NodeViewWrapper
      className={`note-callout note-callout-${color}`}
      data-type="note-callout"
    >
      <span
        className="note-callout-icon-wrap"
        contentEditable={false}
        ref={rootRef}
      >
        {editable ? (
          <>
            <button
              type="button"
              className={`note-callout-icon-button ${isOpen ? "is-open" : ""}`}
              title="選擇圖示"
              aria-label={`選擇圖示（目前 ${icon}）`}
              onClick={() => setIsOpen((previous) => !previous)}
            >
              {icon}
            </button>

            {isOpen && (
              <span className="note-callout-icon-popover">
                {ICON_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`note-callout-icon-option ${option === icon ? "is-active" : ""}`}
                    title={option}
                    aria-label={`圖示 ${option}`}
                    onClick={() => {
                      updateAttributes({ icon: option });
                      setIsOpen(false);
                    }}
                  >
                    {option}
                  </button>
                ))}
              </span>
            )}
          </>
        ) : (
          <span className="note-callout-icon">{icon}</span>
        )}
      </span>

      <NodeViewContent className="note-callout-body" />
    </NodeViewWrapper>
  );
}

export default NoteCalloutView;
