import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Trash2 } from "lucide-react";

import { TAG_COLORS, getColorStyle } from "../tagUtils";
import TagLanguageField from "./TagLanguageField";
import "./TagPicker.css";

const PICKER_WIDTH = 240;
const PICKER_MAX_HEIGHT = 380;
const CREATABLE_COLORS = TAG_COLORS.filter(
  (color) => color.id !== "default"
);

function getPickerPosition(anchorElement) {
  const rect = anchorElement.getBoundingClientRect();

  return {
    top: Math.max(
      8,
      Math.min(rect.bottom + 6, window.innerHeight - PICKER_MAX_HEIGHT)
    ),
    left: Math.max(
      8,
      Math.min(rect.left, window.innerWidth - PICKER_WIDTH - 8)
    ),
  };
}

function TagPicker({
  anchorElement,
  language,
  tags,
  attachedIds,
  onToggle,
  onCreate,
  onDelete,
  onClose,
}) {
  const pickerRef = useRef(null);
  const [position, setPosition] = useState(() =>
    getPickerPosition(anchorElement)
  );
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("gray");
  const [appliesEn, setAppliesEn] = useState(true);
  const [appliesJa, setAppliesJa] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function updatePosition() {
      if (!anchorElement?.isConnected) return;

      setPosition((previous) => {
        const next = getPickerPosition(anchorElement);

        return previous.top === next.top && previous.left === next.left
          ? previous
          : next;
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchorElement]);

  useEffect(() => {
    function handleMouseDown(event) {
      // 點在同一個觸發按鈕上時交給按鈕自己切換開關
      if (event.target.closest?.(".vocab-tag-button, .detail-tag-add")) {
        return;
      }

      if (pickerRef.current?.contains(event.target)) return;

      onClose();
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const { top, left } = position;

  async function handleCreate(event) {
    event.preventDefault();

    const name = newName.trim();

    if (!name || isCreating) return;

    setIsCreating(true);
    setError("");

    try {
      const created = await onCreate(name, newColor, {
        appliesEn,
        appliesJa,
      });

      if (created) {
        await onToggle(created, false);
      }

      setNewName("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDelete(tag) {
    setError("");

    try {
      await onDelete(tag);
      setConfirmDeleteId(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return createPortal(
    <div
      className="tag-picker"
      style={{ top, left, width: PICKER_WIDTH }}
      ref={pickerRef}
    >
      <p className="tag-picker-title">標籤</p>

      <div className="tag-picker-list">
        {tags.length === 0 && (
          <p className="tag-picker-empty">還沒有標籤，可在下方建立。</p>
        )}

        {tags.map((tag) => {
          const isAttached = attachedIds.includes(tag.id);
          const isConfirming = confirmDeleteId === tag.id;

          return (
            <div
              key={tag.id}
              className={`tag-picker-item ${isAttached ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="tag-picker-toggle"
                onClick={() => onToggle(tag, isAttached)}
              >
                <span
                  className="tag-picker-chip"
                  style={getColorStyle(tag.color)}
                >
                  {tag.name}
                </span>

                <span className="tag-picker-check">
                  {isAttached && <Check size={13} strokeWidth={2.4} />}
                </span>
              </button>

              {isConfirming ? (
                <span className="tag-picker-confirm">
                  <button
                    type="button"
                    className="tag-picker-confirm-delete"
                    onClick={() => handleDelete(tag)}
                  >
                    刪除
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    取消
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="tag-picker-delete"
                  aria-label={`刪除標籤 ${tag.name}`}
                  title="刪除標籤"
                  onClick={() => setConfirmDeleteId(tag.id)}
                >
                  <Trash2 size={12} strokeWidth={1.8} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <form className="tag-picker-create" onSubmit={handleCreate}>
        <div className="tag-picker-create-row">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="建立新標籤"
            maxLength={100}
            aria-label="新標籤名稱"
          />

          <button
            type="submit"
            aria-label="建立並套用標籤"
            disabled={!newName.trim() || isCreating}
          >
            <Plus size={14} strokeWidth={2.2} />
          </button>
        </div>

        <div className="tag-picker-colors" role="group" aria-label="標籤顏色">
          {CREATABLE_COLORS.map((color) => (
            <button
              key={color.id}
              type="button"
              className={`tag-picker-color ${newColor === color.id ? "is-selected" : ""}`}
              style={{
                background: color.background,
                borderColor: color.border,
              }}
              aria-label={color.label}
              title={color.label}
              onClick={() => setNewColor(color.id)}
            />
          ))}
        </div>

        <TagLanguageField
          language={language}
          appliesEn={appliesEn}
          appliesJa={appliesJa}
          onChange={({ appliesEn: nextEn, appliesJa: nextJa }) => {
            setAppliesEn(nextEn);
            setAppliesJa(nextJa);
          }}
        />
      </form>

      {error && (
        <p className="tag-picker-error" role="alert">
          {error}
        </p>
      )}
    </div>,
    document.body
  );
}

export default TagPicker;
