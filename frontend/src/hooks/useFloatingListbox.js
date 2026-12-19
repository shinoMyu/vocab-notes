import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;

// 浮動 listbox（排序選單、上層筆記下拉）共用的定位、開合與鍵盤移動邏輯
export default function useFloatingListbox({
  align = "right",
  minWidth = 0,
  optionCount = 0,
  repositionKey = "",
  focusRef,
}) {
  const baseId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef([]);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const safeActiveIndex =
    optionCount > 0 ? Math.min(activeIndex, optionCount - 1) : 0;

  function openMenu() {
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

  // 選單掛載後量測實際大小再定位，空間不足時往上開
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
    const width =
      align === "left" ? Math.max(triggerRect.width, minWidth) : menuRect.width;
    const left =
      align === "right"
        ? Math.max(
            VIEWPORT_MARGIN,
            Math.min(
              triggerRect.right - menuRect.width,
              window.innerWidth - menuRect.width - VIEWPORT_MARGIN
            )
          )
        : Math.max(
            VIEWPORT_MARGIN,
            Math.min(
              triggerRect.left,
              window.innerWidth - width - VIEWPORT_MARGIN
            )
          );

    setPosition({ top, left, width });
  }, [align, isOpen, minWidth, repositionKey]);

  useEffect(() => {
    if (!isOpen) return;

    const target = focusRef?.current ?? menuRef.current;

    if (target && document.activeElement !== target) {
      target.focus({ preventScroll: true });
    }
  }, [focusRef, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleMouseDown(event) {
      // 點在觸發按鈕上時交給按鈕自己的 click 切換
      if (triggerRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;

      closeMenu();
    }

    function handleViewportChange(event) {
      if (event?.target && menuRef.current?.contains(event.target)) return;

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

  useEffect(() => {
    if (!isOpen || optionCount === 0) return;

    optionRefs.current[safeActiveIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, optionCount, safeActiveIndex]);

  function moveActive(index) {
    if (optionCount === 0) return;

    setActiveIndex(((index % optionCount) + optionCount) % optionCount);
  }

  return {
    baseId,
    triggerRef,
    menuRef,
    optionRefs,
    isOpen,
    position,
    activeIndex,
    safeActiveIndex,
    setActiveIndex,
    openMenu,
    closeMenu,
    moveActive,
  };
}
