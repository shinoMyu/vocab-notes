import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import LoadErrorState from "../../components/LoadErrorState";
import SearchBar from "../../components/SearchBar";
import NoteIndexList from "../../components/NoteIndexList";
import SortMenu from "../../components/SortMenu";
import useNotesList from "../../hooks/useNotesList";
import useNoteSort from "../../hooks/useNoteSort";
import { isOverviewNote, parseOverviewSections } from "./overview";
import {
  PROGRAMMING_CATEGORIES,
  getCategoryTone,
  normalizeProgrammingNote,
} from "./noteData";
import { sortNotes, toPlainText } from "../../utils/noteUtils";

import "./programming-home.css";

const NO_OVERVIEW_SECTIONS = new Map();

// 每篇只歸在主分類（categories[0]）底下，其餘分類顯示在列上；
// 展開 SE 介紹時，摘要小卡會排在該分類筆記列前方
function buildGroups(notes, overviewByCategory = NO_OVERVIEW_SECTIONS) {
  const groups = PROGRAMMING_CATEGORIES.filter(
    (category) =>
      notes.some((note) => note.categories[0] === category) ||
      overviewByCategory.has(category)
  ).map((category) => ({
    key: category,
    label: category,
    tone: getCategoryTone(category),
    notes: notes.filter((note) => note.categories[0] === category),
    overviewSections: overviewByCategory.get(category) ?? [],
    createState: { category },
  }));

  const uncategorized = notes.filter((note) => note.categories.length === 0);
  const uncategorizedSections =
    overviewByCategory.get("uncategorized") ?? [];

  if (uncategorized.length > 0 || uncategorizedSections.length > 0) {
    groups.push({
      key: "uncategorized",
      label: "未分類",
      tone: "slate",
      notes: uncategorized,
      overviewSections: uncategorizedSections,
      createState: {},
    });
  }

  return groups;
}

function Programming() {
  const { notes, isLoading, loadError, handleReload } = useNotesList(
    "PROGRAMMING",
    normalizeProgrammingNote
  );
  const { sortKey, sortDirection, sortMenuProps } = useNoteSort();
  const [keyword, setKeyword] = useState("");
  const [isOverviewExpanded, setIsOverviewExpanded] = useState(false);

  const overviewNote = useMemo(
    () => notes.find(isOverviewNote) ?? null,
    [notes]
  );
  // 總覽內容只作為各分類的介紹小卡，不列入筆記列表
  const regularNotes = useMemo(
    () => notes.filter((note) => !isOverviewNote(note)),
    [notes]
  );

  const overviewSections = useMemo(
    () => (overviewNote ? parseOverviewSections(overviewNote.content) : []),
    [overviewNote]
  );
  const overviewByCategory = useMemo(() => {
    const map = new Map();

    for (const section of overviewSections) {
      const key = PROGRAMMING_CATEGORIES.includes(section.category)
        ? section.category
        : "uncategorized";
      const list = map.get(key) ?? [];

      list.push(section);
      map.set(key, list);
    }

    return map;
  }, [overviewSections]);

  const normalizedKeyword = keyword.trim().toLowerCase();
  const hasKeyword = Boolean(normalizedKeyword);

  const filteredNotes = useMemo(
    () =>
      sortNotes(regularNotes, sortKey, sortDirection).filter((note) => {
        if (!normalizedKeyword) return true;

        const searchableText = [
          note.title,
          ...note.categories,
          toPlainText(note.content),
        ]
          .join(" ")
          .toLowerCase();

        return searchableText.includes(normalizedKeyword);
      }),
    [regularNotes, normalizedKeyword, sortKey, sortDirection]
  );

  const groups = useMemo(
    () =>
      buildGroups(
        filteredNotes,
        isOverviewExpanded && !hasKeyword
          ? overviewByCategory
          : NO_OVERVIEW_SECTIONS
      ),
    [filteredNotes, hasKeyword, isOverviewExpanded, overviewByCategory]
  );

  const guideCategories = useMemo(
    () =>
      PROGRAMMING_CATEGORIES.map((category) => ({
        category,
        count: regularNotes.filter(
          (note) => note.categories[0] === category
        ).length,
      })).filter((item) => item.count > 0),
    [regularNotes]
  );

  function handleIntroClick(event) {
    const header = event.target.closest?.(".note-fold-header");
    if (!header) return;

    const block = header.closest('[data-type="fold-block"]');
    if (!block) return;

    const isCollapsed = !block.classList.contains("is-collapsed");

    block.classList.toggle("is-collapsed", isCollapsed);
    block.setAttribute("data-open", String(!isCollapsed));

    const caret = header.querySelector(".note-fold-caret");
    if (caret) {
      caret.setAttribute("aria-label", isCollapsed ? "展開" : "收合");
      caret.setAttribute("aria-expanded", String(!isCollapsed));
    }
  }

  function handleCategoryJump(category) {
    const target = document.querySelector(
      `.programming-home [data-group-key="${category}"]`
    );

    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="programming-home">
      <header className="note-index-heading">
        <div className="note-index-heading-info">
          <p className="note-index-eyebrow">PROGRAMMING NOTES</p>

          <h1>
            {overviewNote ? "程式與技術筆記（SE）" : "程式與技術筆記"}
          </h1>
        </div>

        <Link to="/programming/new" className="note-button-primary">
          <Plus size={16} strokeWidth={2} />
          新增筆記
        </Link>
      </header>

      <div className="note-index-toolbar">
        <div className="note-index-search">
          <SearchBar
            value={keyword}
            onChange={setKeyword}
            placeholder="搜尋標題、分類或內容…"
            ariaLabel="搜尋程式筆記"
            onSubmit={(value) => setKeyword(value)}
          />
        </div>

        {!isLoading && !loadError && regularNotes.length > 0 && (
          <span className="note-index-count">
            共 {regularNotes.length} 篇筆記
          </span>
        )}

        <div className="note-index-toolbar-meta">
          {notes.length > 0 && <SortMenu {...sortMenuProps} />}
        </div>
      </div>

      {isLoading ? (
        <div className="note-index-empty">
          <p>正在載入程式筆記…</p>
        </div>
      ) : loadError ? (
        <LoadErrorState
          title="無法載入程式筆記"
          message={loadError}
          onRetry={handleReload}
        />
      ) : regularNotes.length === 0 && !overviewNote ? (
        <div className="note-index-empty">
          <p>還沒有任何筆記。先把一個技術主題記下來吧。</p>

          <Link to="/programming/new" className="note-button-primary">
            新增第一篇筆記
          </Link>
        </div>
      ) : (
        <>
          {!hasKeyword && overviewNote && (
            <section
              className="programming-guide-card"
              aria-labelledby="programming-guide-title"
            >
              <div className="programming-guide-top">
                <div className="programming-guide-info">
                  <p className="programming-guide-eyebrow">SE GUIDE</p>

                  <h2 id="programming-guide-title">SE 導覽</h2>

                  <p className="programming-guide-description">
                    程式基礎、程式語言、資料結構與演算法、資料庫與作業系統的學習路線與筆記入口。
                  </p>
                </div>

                <button
                  type="button"
                  className="note-button-secondary programming-guide-toggle"
                  aria-expanded={isOverviewExpanded}
                  onClick={() =>
                    setIsOverviewExpanded((previous) => !previous)
                  }
                >
                  {isOverviewExpanded ? "收合" : "展開"}
                </button>
              </div>

              {guideCategories.length > 0 && (
                <div
                  className="programming-guide-categories"
                  aria-label="前往分類"
                >
                  {guideCategories.map(({ category, count }) => (
                    <button
                      key={category}
                      type="button"
                      className={`programming-guide-category note-tone-${getCategoryTone(category)}`}
                      onClick={() => handleCategoryJump(category)}
                    >
                      {category}
                      <span className="programming-guide-category-count">
                        {count}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {groups.length > 0 ? (
            <NoteIndexList
              groups={groups}
              basePath="/programming"
              createPath="/programming/new"
              expandAll={hasKeyword}
              onOverviewContentClick={handleIntroClick}
            />
          ) : (
            <div className="note-index-empty">
              <p>
                {hasKeyword ? "沒有符合的筆記，試試其他關鍵字。" : "還沒有其他筆記。"}
              </p>

              {hasKeyword && (
                <button type="button" onClick={() => setKeyword("")}>
                  清除搜尋
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default Programming;
