import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Check, ChevronDown } from "lucide-react";

import useFloatingListbox from "../../hooks/useFloatingListbox";

import "./sort-menu.css";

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
  const {
    baseId,
    triggerRef,
    menuRef,
    optionRefs,
    isOpen,
    position,
    activeIndex,
    setActiveIndex,
    openMenu,
    closeMenu,
    moveActive,
  } = useFloatingListbox({
    align: "right",
    optionCount: options.length,
  });

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  );
  const selectedOption = options[selectedIndex];
  const directionLabel = directionLabels?.[value]?.[direction];
  const canToggleDirection = Boolean(
    directionLabel && onDirectionChange
  );

  function handleOpen() {
    setActiveIndex(selectedIndex);
    openMenu();
  }

  function selectOption(option) {
    if (option.value !== value) {
      onChange(option.value);
    }

    closeMenu({ restoreFocus: true });
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) handleOpen();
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
        onClick={() => (isOpen ? closeMenu() : handleOpen())}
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
