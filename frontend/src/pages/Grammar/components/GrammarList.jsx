import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, FileText, MoreHorizontal, Plus } from "lucide-react";

import SearchBar from "../../../components/SearchBar";
import SortMenu from "../../../components/SortMenu";
import {
  NOTE_GROUP_PREVIEW_COUNT,
  NOTE_SORT_DIRECTION_LABELS,
  NOTE_SORT_OPTIONS,
  formatUpdatedAt,
  orderGroupNotes,
  sortNotes,
} from "../../../utils/noteUtils";
import {
  LANGUAGE_OPTIONS,
  getCategoriesForLanguage,
  getCategoryTone,
} from "../grammarData";

function buildCategoryGroups(notes, language) {
  const categories = [
    ...new Set([
      ...getCategoriesForLanguage(language),
      ...notes.flatMap((note) => note.categories),
    ]),
  ];

  // 每篇只歸在主分類（categories[0]）底下，其餘分類顯示在列上
  return [
    ...categories.map((category) => ({
      key: category,
      label: category,
      tone: getCategoryTone(category),
      notes: notes.filter((note) => note.categories[0] === category),
    })),
    {
      key: "uncategorized",
      label: "未分類",
      tone: "slate",
      isUncategorized: true,
      notes: notes.filter((note) => note.categories.length === 0),
    },
  ].filter((group) => group.notes.length > 0);
}

function GrammarList({ notes }) {
  const [keyword, setKeyword] = useState("");
  const [activeLanguage, setActiveLanguage] = useState(
    LANGUAGE_OPTIONS[0].value
  );
  const [collapsedKeys, setCollapsedKeys] = useState([]);
  const [showAllKeys, setShowAllKeys] = useState([]);
  const [sortKey, setSortKey] = useState("updated");
  const [sortDirection, setSortDirection] = useState("desc");

  const normalizedKeyword = keyword.trim().toLowerCase();
  const sortedNotes = useMemo(
    () => sortNotes(notes, sortKey, sortDirection),
    [notes, sortKey, sortDirection]
  );

  function handleSortKeyChange(nextKey) {
    setSortKey(nextKey);
    setSortDirection(nextKey === "title" ? "asc" : "desc");
  }

  const visibleNotes = useMemo(
    () =>
      sortedNotes.filter((note) => {
        if (!normalizedKeyword) return true;

        const searchableText = [
          note.title,
          ...note.categories,
          ...note.relatedVocab.map((item) => item.term),
        ]
          .join(" ")
          .toLowerCase();

        return searchableText.includes(normalizedKeyword);
      }),
    [sortedNotes, normalizedKeyword]
  );

  const sections = useMemo(
    () =>
      LANGUAGE_OPTIONS.map((option) => {
        const sectionNotes = visibleNotes.filter(
          (note) => note.language === option.value
        );

        return {
          ...option,
          notes: sectionNotes,
          groups: buildCategoryGroups(sectionNotes, option.value),
        };
      }),
    [visibleNotes]
  );

  const visibleSections = useMemo(
    () =>
      sections.filter(
        (section) => !normalizedKeyword || section.notes.length > 0
      ),
    [sections, normalizedKeyword]
  );

  const displayLanguage = visibleSections.some(
    (section) => section.value === activeLanguage
  )
    ? activeLanguage
    : visibleSections[0]?.value;

  function toggleGroup(key) {
    setCollapsedKeys((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key]
    );
  }

  function toggleShowAll(key) {
    setShowAllKeys((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key]
    );
  }

  return (
    <div className="grammar-list">
      <div className="grammar-index-toolbar">
        <div className="grammar-index-search">
          <SearchBar
            value={keyword}
            onChange={setKeyword}
            placeholder="搜尋標題、分類或相關單字…"
            ariaLabel="搜尋文法筆記"
            onSubmit={(value) => setKeyword(value)}
          />
        </div>

        {notes.length > 0 && (
          <SortMenu
            value={sortKey}
            options={NOTE_SORT_OPTIONS}
            onChange={handleSortKeyChange}
            direction={sortDirection}
            directionLabels={NOTE_SORT_DIRECTION_LABELS}
            onDirectionChange={setSortDirection}
          />
        )}

        {visibleSections.length > 0 && (
          <div className="grammar-language-switch">
            {sections.map((section) => (
              <button
                key={section.value}
                type="button"
                className={
                  section.value === displayLanguage ? "is-active" : ""
                }
                aria-pressed={section.value === displayLanguage}
                disabled={normalizedKeyword && section.notes.length === 0}
                onClick={() => setActiveLanguage(section.value)}
              >
                {section.label}
                <span className="grammar-language-switch-count">
                  {section.notes.length}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {normalizedKeyword && visibleNotes.length === 0 ? (
        <div className="grammar-list-empty">
          <p>沒有符合的筆記，試試其他關鍵字。</p>

          <button type="button" onClick={() => setKeyword("")}>
            清除搜尋
          </button>
        </div>
      ) : (
        <div className="grammar-language-sections">
          {visibleSections.map((section) => (
            <section
              className={`grammar-language-section ${
                section.value === displayLanguage ? "is-active" : ""
              }`}
              key={section.value}
            >
                <div className="grammar-language-header">
                  <span
                    className={`grammar-lang-badge ${section.value}`}
                  >
                    {section.short}
                  </span>

                  <h2 className="grammar-language-title">
                    {section.label}文法
                  </h2>

                  <span className="grammar-language-count">
                    {section.notes.length} 篇
                  </span>

                  <Link
                    to="/grammar/new"
                    state={{ language: section.value }}
                    className="grammar-language-add"
                    aria-label={`新增${section.label}文法筆記`}
                    title={`新增${section.label}文法筆記`}
                  >
                    <Plus size={14} strokeWidth={2} />
                    新增
                  </Link>
                </div>

                {section.groups.length > 0 ? (
                  <div className="grammar-groups">
                    {section.groups.map((group) => {
                      const groupKey = `${section.value}:${group.key}`;
                      const isCollapsed =
                        !normalizedKeyword && collapsedKeys.includes(groupKey);
                      const orderedNotes = orderGroupNotes(group.notes);
                      const isShowingAll =
                        Boolean(normalizedKeyword) ||
                        showAllKeys.includes(groupKey);
                      const visibleNotes = isShowingAll
                        ? orderedNotes
                        : orderedNotes.slice(0, NOTE_GROUP_PREVIEW_COUNT);
                      const hiddenCount =
                        orderedNotes.length - NOTE_GROUP_PREVIEW_COUNT;
                      const createState = group.isUncategorized
                        ? { language: section.value }
                        : {
                            language: section.value,
                            category: group.key,
                          };

                      return (
                        <section className="grammar-group" key={groupKey}>
                          <div className="grammar-group-header">
                            <button
                              type="button"
                              className="grammar-group-toggle"
                              aria-expanded={!isCollapsed}
                              onClick={() => toggleGroup(groupKey)}
                            >
                              <ChevronDown
                                size={15}
                                strokeWidth={2}
                                className={`grammar-group-chevron ${isCollapsed ? "is-collapsed" : ""}`}
                              />

                              <span
                                className={`grammar-group-chip note-tone-${group.tone}`}
                              >
                                {group.label}
                              </span>

                              <span className="grammar-group-count">
                                {group.notes.length} 篇
                              </span>
                            </button>

                            <Link
                              to="/grammar/new"
                              state={createState}
                              className="grammar-group-add"
                              aria-label={`在「${group.label}」新增筆記`}
                              title={`在「${group.label}」新增筆記`}
                            >
                              <Plus size={15} strokeWidth={2} />
                            </Link>
                          </div>

                          {!isCollapsed && (
                            <div className="grammar-group-rows">
                              {visibleNotes.map((note) => (
                                <Link
                                  to={`/grammar/${note.id}`}
                                  className="grammar-index-row"
                                  key={note.id}
                                >
                                  <span className="grammar-index-row-icon">
                                    <FileText
                                      size={16}
                                      strokeWidth={1.7}
                                    />
                                  </span>

                                  <span className="grammar-index-row-main">
                                    <span className="grammar-index-row-title">
                                      {note.title || "未命名筆記"}
                                    </span>

                                    {note.categories.length > 1 && (
                                      <span className="grammar-index-row-categories">
                                        {note.categories
                                          .slice(1)
                                          .map((category) => (
                                            <span
                                              key={category}
                                              className={`grammar-index-row-chip note-tone-${getCategoryTone(category)}`}
                                            >
                                              {category}
                                            </span>
                                          ))}
                                      </span>
                                    )}
                                  </span>

                                  <span className="grammar-index-row-date">
                                    {formatUpdatedAt(note.updatedAt)}
                                  </span>
                                </Link>
                              ))}

                              {!normalizedKeyword && hiddenCount > 0 && (
                                <button
                                  type="button"
                                  className="note-list-more"
                                  aria-expanded={isShowingAll}
                                  onClick={() => toggleShowAll(groupKey)}
                                >
                                  <MoreHorizontal size={16} strokeWidth={2} />
                                  {isShowingAll
                                    ? "收合"
                                    : `還有 ${hiddenCount} 篇`}
                                </button>
                              )}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <p className="grammar-language-empty">
                    {normalizedKeyword
                      ? `沒有符合的${section.label}筆記。`
                      : `尚未有${section.label}文法筆記。`}
                  </p>
                )}
              </section>
            ))}
          </div>
      )}
    </div>
  );
}

export default GrammarList;
