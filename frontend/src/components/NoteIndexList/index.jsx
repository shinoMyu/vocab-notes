import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, FileText, MoreHorizontal, Plus } from "lucide-react";

import {
  NOTE_GROUP_PREVIEW_COUNT,
  formatUpdatedAt,
  orderGroupNotes,
} from "../../utils/noteUtils";
import { getCategoryTone } from "../../utils/noteTones";

import "./note-index.css";

function NoteIndexList({ groups, basePath, createPath, expandAll = false }) {
  const [collapsedKeys, setCollapsedKeys] = useState([]);
  const [showAllKeys, setShowAllKeys] = useState([]);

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
    <div className="note-index-groups">
      {groups.map((group) => {
        const isCollapsed = !expandAll && collapsedKeys.includes(group.key);
        const orderedNotes = orderGroupNotes(group.notes);
        const isShowingAll = expandAll || showAllKeys.includes(group.key);
        const visibleNotes = isShowingAll
          ? orderedNotes
          : orderedNotes.slice(0, NOTE_GROUP_PREVIEW_COUNT);
        const hiddenCount = orderedNotes.length - NOTE_GROUP_PREVIEW_COUNT;

        return (
          <section className="note-index-group" key={group.key}>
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

                  <span className="note-index-group-count">
                    {group.notes.length} 篇
                  </span>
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
              <div className="note-index-rows">
                {visibleNotes.map((note) => (
                  <Link
                    to={`${basePath}/${note.id}`}
                    className="note-index-row"
                    key={note.id}
                  >
                    <span className="note-index-row-icon">
                      <FileText size={16} strokeWidth={1.7} />
                    </span>

                    <span className="note-index-row-main">
                      <span className="note-index-row-title">
                        {note.title || "未命名筆記"}
                      </span>

                      {note.categories.length > 1 && (
                        <span className="note-index-row-categories">
                          {note.categories.slice(1).map((category) => (
                            <span
                              key={category}
                              className={`note-index-row-chip note-tone-${getCategoryTone(category)}`}
                            >
                              {category}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>

                    <span className="note-index-row-date">
                      {formatUpdatedAt(note.updatedAt)}
                    </span>
                  </Link>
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
          </section>
        );
      })}
    </div>
  );
}

export default NoteIndexList;
