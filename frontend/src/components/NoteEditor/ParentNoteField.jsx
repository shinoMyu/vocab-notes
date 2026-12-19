import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Check, ChevronDown, FileText, Search } from "lucide-react";

import { getNotes } from "../../api/notes";
import useFloatingListbox from "../../hooks/useFloatingListbox";

const MENU_WIDTH = 292;

function ParentNoteField({ noteType, basePath, draft, isEditing, onChange }) {
  const [notes, setNotes] = useState([]);
  const [query, setQuery] = useState("");
  const searchRef = useRef(null);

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

  const {
    baseId,
    triggerRef,
    menuRef,
    optionRefs,
    isOpen,
    position,
    safeActiveIndex: activeIndex,
    setActiveIndex,
    openMenu,
    closeMenu,
    moveActive,
  } = useFloatingListbox({
    align: "left",
    minWidth: MENU_WIDTH,
    optionCount: options.length,
    repositionKey: query,
    focusRef: searchRef,
  });

  const selectedCandidate = candidates.find(
    (note) => String(note.id) === currentValue
  );
  const selectedLabel = !currentValue
    ? "無（頂層筆記）"
    : selectedCandidate
      ? selectedCandidate.title || "未命名筆記"
      : notes.find((note) => note.id === draft.parentId)?.title ||
        "上層筆記";

  function handleOpen() {
    const selectedIndex = currentValue
      ? candidates.findIndex(
          (note) => String(note.id) === currentValue
        ) + 1
      : 0;

    setQuery("");
    setActiveIndex(selectedIndex > 0 ? selectedIndex : 0);
    openMenu();
  }

  function selectOption(option) {
    if (option.value !== currentValue) {
      onChange({
        parentId: option.value ? Number(option.value) : null,
      });
    }

    closeMenu({ restoreFocus: true });
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) handleOpen();
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      closeMenu();
    }
  }

  function handleSearchKeyDown(event) {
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
        event.preventDefault();
        if (options[activeIndex]) {
          selectOption(options[activeIndex]);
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
    options.length > 0 ? `${baseId}-option-${activeIndex}` : undefined;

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
          onClick={() => (isOpen ? closeMenu() : handleOpen())}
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
                      className={`note-parent-option ${index === activeIndex ? "is-active" : ""} ${isSelected ? "is-selected" : ""}`}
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
