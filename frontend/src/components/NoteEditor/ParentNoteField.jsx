import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Check, ChevronDown, FileText, Search } from "lucide-react";

import { getNotes } from "../../api/notes";

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;
const MENU_WIDTH = 292;

function ParentNoteField({ noteType, basePath, draft, isEditing, onChange }) {
  const baseId = useId();
  const [notes, setNotes] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: noteType })
      .then((data) => {
        if (!cancelled) setNotes(data);
      })
      .catch(() => {
        // 上層筆記清單載入失敗不影響筆記內容，下拉只留「無」
        if (!cancelled) setNotes([]);
      });

    return () => {
      cancelled = true;
    };
  }, [noteType]);

  const topLevelCandidates = useMemo(
    () =>
      notes.filter(
        (note) => note.parentId == null && note.id !== draft.id
      ),
    [notes, draft.id]
  );

  const candidates = useMemo(() => {
    const draftCategories = draft.categories ?? [];

    if (draftCategories.length === 0) return topLevelCandidates;

    return topLevelCandidates.filter((note) =>
      note.categories?.some((category) =>
        draftCategories.includes(category)
      )
    );
  }, [topLevelCandidates, draft.categories]);

  const hasDraftCategory = (draft.categories ?? []).length > 0;

  const options = useMemo(() => {
    const allOptions = [
      { value: "", label: "無（頂層筆記）", searchText: "無 頂層 筆記" },
      ...candidates.map((note) => {
        const title = note.title || "未命名筆記";
        const category = note.categories?.[0] ?? "";

        return {
          value: String(note.id),
          label: title,
          category,
          searchText: `${title} ${note.categories?.join(" ") ?? ""}`.toLowerCase(),
        };
      }),
    ];
    const keyword = query.trim().toLowerCase();

    if (!keyword) return allOptions;

    return allOptions.filter((option) =>
      option.searchText.includes(keyword)
    );
  }, [candidates, query]);

  const currentValue = draft.parentId == null ? "" : String(draft.parentId);
  const safeActiveIndex = Math.min(activeIndex, options.length - 1);

  const selectedCandidate = candidates.find(
    (note) => String(note.id) === currentValue
  );
  const selectedLabel = !currentValue
    ? "無（頂層筆記）"
    : selectedCandidate
      ? selectedCandidate.title || "未命名筆記"
      : notes.find((note) => note.id === draft.parentId)?.title ||
        "上層筆記";

  function openMenu() {
    const selectedIndex = currentValue
      ? candidates.findIndex(
          (note) => String(note.id) === currentValue
        ) + 1
      : 0;

    setQuery("");
    setActiveIndex(selectedIndex > 0 ? selectedIndex : 0);
    setPosition(null);
    setIsOpen(true);
  }

  function closeMenu({ restoreFocus = false } = {}) {
    setIsOpen(false);
    setPosition(null);

    if (restoreFocus) triggerRef.current?.focus();
  }

  function selectOption(option) {
    if (option.value !== currentValue) {
      onChange({
        parentId: option.value ? Number(option.value) : null,
      });
    }

    closeMenu({ restoreFocus: true });
  }

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleMouseDown = (event) => {
      if (triggerRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;

      closeMenu();
    };

    const handleViewportChange = (event) => {
      if (event?.target && menuRef.current?.contains(event.target)) return;
      closeMenu();
    };

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;

    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const width = Math.max(triggerRect.width, MENU_WIDTH);
    const belowTop = triggerRect.bottom + MENU_GAP;
    const fitsBelow =
      belowTop + menuRect.height <= window.innerHeight - VIEWPORT_MARGIN;

    const top = fitsBelow
      ? belowTop
      : Math.max(VIEWPORT_MARGIN, triggerRect.top - MENU_GAP - menuRect.height);

    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(
        triggerRect.left,
        window.innerWidth - width - VIEWPORT_MARGIN
      )
    );

    setPosition({ top, left, width });

    if (document.activeElement !== searchRef.current) {
      searchRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, query, options.length]);

  useEffect(() => {
    if (!isOpen) return;

    optionRefs.current[safeActiveIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, safeActiveIndex]);

  function moveActive(index) {
    if (options.length === 0) return;

    const count = options.length;
    setActiveIndex(((index % count) + count) % count);
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) openMenu();
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      closeMenu();
    }
  }

  function handleSearchKeyDown(event) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(safeActiveIndex + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(safeActiveIndex - 1);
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
        event.preventDefault();
        if (options[safeActiveIndex]) {
          selectOption(options[safeActiveIndex]);
        }
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        closeMenu({ restoreFocus: true });
        break;
      case "Tab":
        closeMenu();
        break;
      default:
        break;
    }
  }

  if (!isEditing) {
    if (!draft.parentId) return null;

    const parent = notes.find((note) => note.id === draft.parentId);

    return (
      <div className="note-meta-group">
        <span className="note-meta-label">上層筆記</span>

        <Link
          className="note-parent-link"
          to={`${basePath}/${draft.parentId}`}
        >
          <FileText size={13} strokeWidth={1.8} aria-hidden="true" />
          {parent?.title || "上層筆記"}
        </Link>
      </div>
    );
  }

  const activeOptionId =
    safeActiveIndex >= 0 ? `${baseId}-option-${safeActiveIndex}` : undefined;

  return (
    <div className="note-meta-group">
      <span className="note-meta-label">上層筆記</span>

      <div className="note-parent-control">
        <button
          ref={triggerRef}
          type="button"
          className="note-parent-trigger"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? `${baseId}-listbox` : undefined}
          aria-label={`上層筆記：${selectedLabel}`}
          onClick={() => (isOpen ? closeMenu() : openMenu())}
          onKeyDown={handleTriggerKeyDown}
        >
          <FileText size={13} strokeWidth={1.8} aria-hidden="true" />
          <span className="note-parent-trigger-value">{selectedLabel}</span>
          <ChevronDown
            className="note-parent-trigger-caret"
            size={13}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </button>

        {isOpen &&
          createPortal(
            <div
              ref={menuRef}
              className="note-parent-popover"
              style={{
                top: position ? position.top : 0,
                left: position ? position.left : 0,
                width: position ? position.width : MENU_WIDTH,
                visibility: position ? "visible" : "hidden",
              }}
            >
              <div className="note-parent-search">
                <Search size={13} strokeWidth={1.8} aria-hidden="true" />

                <input
                  ref={searchRef}
                  className="note-parent-search-input"
                  type="text"
                  value={query}
                  placeholder="搜尋筆記標題或分類"
                  aria-label="搜尋上層筆記"
                  role="combobox"
                  aria-expanded="true"
                  aria-autocomplete="list"
                  aria-controls={`${baseId}-listbox`}
                  aria-activedescendant={activeOptionId}
                  spellCheck={false}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
              </div>

              <div
                id={`${baseId}-listbox`}
                className="note-parent-listbox"
                role="listbox"
                aria-label="上層筆記選項"
              >
                {options.map((option, index) => {
                  const isSelected = option.value === currentValue;

                  return (
                    <div
                      key={option.value || "none"}
                      ref={(node) => {
                        optionRefs.current[index] = node;
                      }}
                      id={`${baseId}-option-${index}`}
                      className={`note-parent-option ${index === safeActiveIndex ? "is-active" : ""} ${isSelected ? "is-selected" : ""}`}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectOption(option)}
                    >
                      <span className="note-parent-option-label">
                        {option.label}
                      </span>

                      {option.category && (
                        <span className="note-parent-option-category">
                          {option.category}
                        </span>
                      )}

                      <span
                        className="note-parent-option-check"
                        aria-hidden="true"
                      >
                        {isSelected && <Check size={13} strokeWidth={2.4} />}
                      </span>
                    </div>
                  );
                })}

                {options.length === 0 && (
                  <div className="note-parent-empty">
                    {hasDraftCategory
                      ? "所屬分類下沒有其他頂層筆記"
                      : "找不到符合的筆記"}
                  </div>
                )}
              </div>
            </div>,
            document.body
          )}
      </div>
    </div>
  );
}

export default ParentNoteField;
