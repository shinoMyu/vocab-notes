import { Link } from "react-router-dom";
import { ChevronDown, MoreHorizontal, Plus } from "lucide-react";

import useToggleKeySet from "../../hooks/useToggleKeySet";
import { getGroupPreview, toPlainText } from "../../utils/noteUtils";
import NoteIndexRow from "./NoteIndexRow";

import "./note-index.css";

function isOverviewSectionCollapsible(section) {
  return (
    toPlainText(section.html).length > 60 ||
    /<(figure|table|pre)\b/i.test(section.html)
  );
}

function NoteIndexList({
  groups,
  basePath,
  createPath,
  expandAll = false,
  onOverviewContentClick,
}) {
  const [collapsedKeys, toggleGroup] = useToggleKeySet();
  const [showAllKeys, toggleShowAll] = useToggleKeySet();
  const [expandedOverviewKeys, toggleOverview] = useToggleKeySet();

  return (
    <div className="note-index-groups">
      {groups.map((group) => {
        const isCollapsed = !expandAll && collapsedKeys.includes(group.key);
        const isShowingAll = expandAll || showAllKeys.includes(group.key);
        const { visibleNotes, hiddenCount } = getGroupPreview(
          group.notes,
          isShowingAll
        );

        return (
          <section
            className="note-index-group"
            key={group.key}
            data-group-key={group.key}
          >
            {group.label && (
              <div className="note-index-group-header">
                <button
                  type="button"
                  className="note-index-group-toggle"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleGroup(group.key)}
                >
                  <ChevronDown
                    size={15}
                    strokeWidth={2}
                    className={`note-index-group-chevron ${isCollapsed ? "is-collapsed" : ""}`}
                  />

                  <span
                    className={`note-index-group-chip note-tone-${group.tone ?? "slate"}`}
                  >
                    {group.label}
                  </span>

                  {group.notes.length > 0 && (
                    <span className="note-index-group-count">
                      {group.notes.length} 篇
                    </span>
                  )}
                </button>

                {group.createState && (
                  <Link
                    to={createPath}
                    state={group.createState}
                    className="note-index-group-add"
                    aria-label={`在「${group.label}」新增筆記`}
                    title={`在「${group.label}」新增筆記`}
                  >
                    <Plus size={15} strokeWidth={2} />
                  </Link>
                )}
              </div>
            )}

            {!isCollapsed && (
              <>
                {group.overviewSections?.length > 0 && (
                  <div className="note-index-overview">
                    {group.overviewSections.map((section, index) => {
                      const overviewKey = `${group.key}-overview-${index}`;
                      const isExpanded =
                        expandedOverviewKeys.includes(overviewKey);
                      const isCollapsible =
                        isOverviewSectionCollapsible(section);

                      return (
                        <article className="note-overview-card" key={overviewKey}>
                          <h3 className="note-overview-card-title">
                            {section.title || "未命名區塊"}
                          </h3>

                          <div
                            className={`note-overview-card-content ${
                              isCollapsible && !isExpanded
                                ? "is-collapsed"
                                : ""
                            }`}
                          >
                            <div
                              className="note-overview-prose note-prose"
                              onClick={onOverviewContentClick}
                              dangerouslySetInnerHTML={{ __html: section.html }}
                            />
                          </div>

                          <footer className="note-overview-card-footer">
                            <span className="note-overview-card-source">
                              SE 總覽摘要
                            </span>

                            {isCollapsible && (
                              <button
                                type="button"
                                className="note-overview-card-toggle"
                                aria-expanded={isExpanded}
                                onClick={() => toggleOverview(overviewKey)}
                              >
                                <ChevronDown
                                  size={16}
                                  strokeWidth={2}
                                  className={`note-overview-card-caret ${
                                    isExpanded ? "is-expanded" : ""
                                  }`}
                                />
                                {isExpanded ? "收合" : "展開內容"}
                              </button>
                            )}
                          </footer>
                        </article>
                      );
                    })}
                  </div>
                )}

                {group.notes.length > 0 && (
                  <div className="note-index-rows">
                    {visibleNotes.map((note) => (
                      <NoteIndexRow
                        key={note.id}
                        note={note}
                        to={`${basePath}/${note.id}`}
                      />
                    ))}

                    {!expandAll && hiddenCount > 0 && (
                      <button
                        type="button"
                        className="note-list-more"
                        aria-expanded={isShowingAll}
                        onClick={() => toggleShowAll(group.key)}
                      >
                        <MoreHorizontal size={16} strokeWidth={2} />
                        {isShowingAll ? "收合" : `還有 ${hiddenCount} 篇`}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default NoteIndexList;
