import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Check, ChevronDown } from "lucide-react";

import "./sort-menu.css";

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;

// 自訂排序下拉選單：原生 select 的系統選單無法配合版面樣式，
// 這裡用按鈕 + listbox（portal 到 body，避免被側欄的 overflow 裁切）
function SortMenu({
  value,
  options,
  onChange,
  direction,
  directionLabels,
  onDirectionChange,
  ariaLabel = "排序方式",
}) {
  const baseId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef([]);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  );
  const selectedOption = options[selectedIndex];
  const directionLabel = directionLabels?.[value]?.[direction];
  const canToggleDirection = Boolean(
    directionLabel && onDirectionChange
  );

  function openMenu() {
    setActiveIndex(selectedIndex);
    setPosition(null);
    setIsOpen(true);
  }

  function closeMenu({ restoreFocus = false } = {}) {
    setIsOpen(false);
    setPosition(null);

    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function selectOption(option) {
    if (option.value !== value) {
      onChange(option.value);
    }
    closeMenu({ restoreFocus: true });
  }

  // 選單掛載後量測實際大小再定位：預設靠右對齊觸發按鈕，空間不足時往上開
  useLayoutEffect(() => {
    if (!isOpen) return;

    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;

    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const belowTop = triggerRect.bottom + MENU_GAP;
    const fitsBelow =
      belowTop + menuRect.height <= window.innerHeight - VIEWPORT_MARGIN;

    const top = fitsBelow
      ? belowTop
      : Math.max(VIEWPORT_MARGIN, triggerRect.top - MENU_GAP - menuRect.height);

    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(
        triggerRect.right - menuRect.width,
        window.innerWidth - menuRect.width - VIEWPORT_MARGIN
      )
    );

    setPosition({ top, left });
    menu.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleMouseDown(event) {
      // 點在觸發按鈕上時交給按鈕自己的 click 切換
      if (triggerRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;

      closeMenu();
    }

    function handleViewportChange() {
      closeMenu();
    }

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen]);

  function moveActive(index) {
    const count = options.length;
    const nextIndex = ((index % count) + count) % count;

    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.scrollIntoView({ block: "nearest" });
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) openMenu();
    }
  }

  function handleMenuKeyDown(event) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(activeIndex + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(activeIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        moveActive(0);
        break;
      case "End":
        event.preventDefault();
        moveActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        selectOption(options[activeIndex]);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        closeMenu({ restoreFocus: true });
        break;
      case "Tab":
        closeMenu();
        break;
      case "ArrowLeft":
      case "ArrowRight":
        // 避免觸發單字詳情的上一個／下一個快捷鍵
        event.stopPropagation();
        break;
      default:
        break;
    }
  }

  const activeOptionId = `${baseId}-option-${activeIndex}`;

  return (
    <div className="sort-controls">
      <button
        ref={triggerRef}
        type="button"
        className="sort-menu-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${baseId}-listbox` : undefined}
        aria-label={`${ariaLabel}：${selectedOption?.label ?? ""}`}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="sort-menu-trigger-label">排序</span>
        <span className="sort-menu-trigger-value">
          {selectedOption?.label}
        </span>
        <ChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
      </button>

      {canToggleDirection && (
        <button
          type="button"
          className="sort-direction"
          onClick={() =>
            onDirectionChange(direction === "desc" ? "asc" : "desc")
          }
          title={`排序方向：${directionLabel}，點擊切換`}
          aria-label={`排序方向：${directionLabel}，點擊切換`}
        >
          {direction === "desc" ? (
            <ArrowDown size={14} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <ArrowUp size={14} strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            id={`${baseId}-listbox`}
            className="sort-menu-listbox"
            style={{
              top: position ? position.top : 0,
              left: position ? position.left : 0,
              visibility: position ? "visible" : "hidden",
            }}
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            aria-activedescendant={activeOptionId}
            onKeyDown={handleMenuKeyDown}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;

              return (
                <div
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  id={`${baseId}-option-${index}`}
                  className={`sort-menu-option ${index === activeIndex ? "is-active" : ""} ${isSelected ? "is-selected" : ""}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectOption(option)}
                >
                  <span>{option.label}</span>

                  <span className="sort-menu-option-check" aria-hidden="true">
                    {isSelected && <Check size={13} strokeWidth={2.4} />}
                  </span>
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}

export default SortMenu;
