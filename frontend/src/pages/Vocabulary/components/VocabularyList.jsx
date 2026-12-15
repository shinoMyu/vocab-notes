import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  GripVertical,
  LayoutGrid,
  List,
  Plus,
  Tag,
  X,
} from "lucide-react";

import SearchBar from "../../../components/SearchBar";
import TagLanguageField from "./TagLanguageField";
import TagPicker from "./TagPicker";
import { getFrequencyBucket, formatPartOfSpeech } from "../vocabularyMeta";
import {
  TAG_COLORS,
  getColorStyle,
  getDerivedTag,
  getTagColorStyle,
} from "../tagUtils";
import "./VocabularyList.css";

const DERIVED_TAGS = ["必須", "超使える", "使える"];
const CREATABLE_COLORS = TAG_COLORS.filter((color) => color.id !== "default");

function VocabularyList({
  entries,
  language,
  selectedId,
  tagColors,
  tags,
  onSelect,
  onImport,
  onCreateTag,
  onAttachTag,
  onDetachTag,
  onDeleteTag,
}) {
  const [keyword, setKeyword] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [collapsedGroups, setCollapsedGroups] = useState({});

  // null 代表「全部」；derived 用頻度分類，custom 用標籤 id
  const [activeFilter, setActiveFilter] = useState(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [importResult, setImportResult] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  const [isTagPopoverOpen, setIsTagPopoverOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("gray");
  const [newTagAppliesEn, setNewTagAppliesEn] = useState(true);
  const [newTagAppliesJa, setNewTagAppliesJa] = useState(true);
  const [tagError, setTagError] = useState("");
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [dragOverTagId, setDragOverTagId] = useState(null);
  const [isDraggingEntry, setIsDraggingEntry] = useState(false);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState(null);
  const [pickerEntryId, setPickerEntryId] = useState(null);
  const [pickerRect, setPickerRect] = useState(null);

  const tagPopoverRef = useRef(null);
  const tagButtonRef = useRef(null);
  const tagInputRef = useRef(null);
  const groupsRef = useRef(null);
  const gridRef = useRef(null);

  // 用左右方向鍵切換單字時，左側清單跟著捲動到目前選取的那一筆
  useEffect(() => {
    if (selectedId == null) return;

    for (const container of [groupsRef.current, gridRef.current]) {
      const node = container?.querySelector(`[data-entry-id="${selectedId}"]`);

      if (node) {
        node.scrollIntoView({ block: "nearest" });
        return;
      }
    }
  }, [selectedId]);

  useEffect(() => {
    if (!isTagPopoverOpen) return;

    tagInputRef.current?.focus();

    function handleMouseDown(event) {
      if (
        tagPopoverRef.current?.contains(event.target) ||
        tagButtonRef.current?.contains(event.target)
      ) {
        return;
      }

      setIsTagPopoverOpen(false);
    }

    document.addEventListener("mousedown", handleMouseDown);

    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isTagPopoverOpen]);

  const customTagCounts = new Map();

  for (const entry of entries) {
    for (const tag of entry.tags ?? []) {
      customTagCounts.set(tag.id, (customTagCounts.get(tag.id) ?? 0) + 1);
    }
  }

  const pickerEntry =
    entries.find((entry) => entry.id === pickerEntryId) ?? null;

  // 標籤被刪除後，原本的篩選條件自動視為「全部」
  const visibleFilter =
    activeFilter?.kind === "custom" &&
    !tags.some((tag) => tag.id === activeFilter.value)
      ? null
      : activeFilter;

  const queryTokens = keyword
    .trim()
    .toLowerCase()
    .split(/[\s\u3000()（）/／・,，]+/)
    .filter(Boolean);

  const filteredEntries = entries
    .filter((entry) => {
      if (!visibleFilter) return true;

      if (visibleFilter.kind === "derived") {
        return getDerivedTag(entry.frequencyRating) === visibleFilter.value;
      }

      return (entry.tags ?? []).some(
        (tag) => tag.id === visibleFilter.value
      );
    })
    .filter((entry) => {
      if (queryTokens.length === 0) return true;

      const text = [
        entry.term,
        entry.pronunciation,
        entry.katakana,
        entry.chineseExplanation,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return queryTokens.every((token) => text.includes(token));
    });

  // 分組檢視：先依頻度標籤歸組；沒有頻度標籤的單字再依自訂標籤歸組，
  // 連自訂標籤都沒有的才收進「未標籤」
  const groupMap = new Map(DERIVED_TAGS.map((tag) => [tag, []]));
  const customGroups = new Map();
  const untaggedEntries = [];

  for (const entry of filteredEntries) {
    const tag = getDerivedTag(entry.frequencyRating);

    if (tag) {
      groupMap.get(tag).push(entry);
      continue;
    }

    const entryTags = entry.tags ?? [];

    if (entryTags.length === 0) {
      untaggedEntries.push(entry);
      continue;
    }

    for (const entryTag of entryTags) {
      if (!customGroups.has(entryTag.id)) {
        customGroups.set(entryTag.id, { tag: entryTag, list: [] });
      }

      customGroups.get(entryTag.id).list.push(entry);
    }
  }

  const groups = [...groupMap.entries()]
    .filter(([, list]) => list.length > 0)
    .map(([tag, list]) => ({ key: tag, label: tag, list }));

  for (const { tag, list } of customGroups.values()) {
    groups.push({
      key: `tag-${tag.id}`,
      label: tag.name,
      tag,
      list,
    });
  }

  if (untaggedEntries.length > 0) {
    groups.push({ key: "untagged", label: "未標籤", list: untaggedEntries });
  }

  function toggleGroup(tag) {
    setCollapsedGroups((previous) => ({
      ...previous,
      [tag]: !previous[tag],
    }));
  }

  function isDerivedActive(tag) {
    return visibleFilter?.kind === "derived" && visibleFilter.value === tag;
  }

  function isCustomActive(tagId) {
    return visibleFilter?.kind === "custom" && visibleFilter.value === tagId;
  }

  function handleToggleDerived(tag) {
    setActiveFilter((previous) =>
      previous?.kind === "derived" && previous.value === tag
        ? null
        : { kind: "derived", value: tag }
    );
  }

  function handleToggleCustom(tagId) {
    setActiveFilter((previous) =>
      previous?.kind === "custom" && previous.value === tagId
        ? null
        : { kind: "custom", value: tagId }
    );
  }

  function handleEntryDragStart(event, entry) {
    event.dataTransfer.setData("text/plain", String(entry.id));
    event.dataTransfer.effectAllowed = "copy";
    setIsDraggingEntry(true);
  }

  function handleEntryDragEnd() {
    setDragOverTagId(null);
    setIsDraggingEntry(false);
  }

  function handleTagDragOver(event, tagId) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";

    setDragOverTagId((previous) => (previous === tagId ? previous : tagId));
  }

  function handleTagDragLeave(event, tagId) {
    if (event.currentTarget.contains(event.relatedTarget)) return;

    setDragOverTagId((previous) => (previous === tagId ? null : previous));
  }

  function handleTagDrop(event, tag) {
    event.preventDefault();
    setDragOverTagId(null);

    const entryId = Number(event.dataTransfer.getData("text/plain"));

    if (Number.isFinite(entryId)) {
      onAttachTag(entryId, tag);
    }
  }

  function closeTagPicker() {
    setPickerEntryId(null);
    setPickerRect(null);
  }

  function openTagPicker(event, entry) {
    event.stopPropagation();

    if (pickerEntryId === entry.id) {
      closeTagPicker();
      return;
    }

    setPickerEntryId(entry.id);
    setPickerRect(event.currentTarget.getBoundingClientRect());
  }

  function handleToggleEntryTag(tag, isAttached) {
    if (!pickerEntryId) return;

    if (isAttached) {
      onDetachTag(pickerEntryId, tag);
      return;
    }

    onAttachTag(pickerEntryId, tag);
  }

  async function handleDeleteTagFromPicker(tag) {
    await deleteTagAndClearFilter(tag);
  }

  // 篩選列上的刪除：成功後關閉行內確認，失敗由 workspace 上方提示
  async function handleConfirmDeleteTag(tag) {
    try {
      await deleteTagAndClearFilter(tag);
    } catch {
      // 錯誤訊息已由 workspace 顯示
    } finally {
      setConfirmDeleteTagId(null);
    }
  }

  async function deleteTagAndClearFilter(tag) {
    await onDeleteTag(tag);

    setActiveFilter((previous) =>
      previous?.kind === "custom" && previous.value === tag.id
        ? null
        : previous
    );
    setConfirmDeleteTagId(null);
  }

  function openTagPopover() {
    setNewTagName("");
    setNewTagColor("gray");
    setNewTagAppliesEn(true);
    setNewTagAppliesJa(true);
    setTagError("");
    setIsTagPopoverOpen(true);
  }

  async function handleCreateTagSubmit(event) {
    event.preventDefault();

    const name = newTagName.trim();

    if (!name || isCreatingTag) return;

    setIsCreatingTag(true);
    setTagError("");

    try {
      await onCreateTag(name, newTagColor, {
        appliesEn: newTagAppliesEn,
        appliesJa: newTagAppliesJa,
      });
      setIsTagPopoverOpen(false);
    } catch (requestError) {
      setTagError(requestError.message);
    } finally {
      setIsCreatingTag(false);
    }
  }

  function closeImportModal() {
    setIsImportOpen(false);
    setImportError("");
    setImportResult(null);
  }

  async function handleImportSubmit() {
    setImportError("");
    setImportResult(null);

    let items;

    try {
      items = JSON.parse(importText);
    } catch {
      setImportError("JSON 格式不正確，請檢查是否為陣列格式。");
      return;
    }

    if (!Array.isArray(items) || items.length === 0) {
      setImportError("請貼上至少一筆單字資料（JSON 陣列）。");
      return;
    }

    setIsImporting(true);

    try {
      const result = await onImport(items);
      setImportResult(result);
    } catch {
      // 失敗時 workspace 上方會顯示錯誤訊息
    } finally {
      setIsImporting(false);
    }
  }

  function renderEntryTags(entry, className) {
    const entryTags = entry.tags ?? [];

    if (entryTags.length === 0) return null;

    return (
      <span className={className}>
        {entryTags.map((tag) => (
          <span
            key={tag.id}
            className="vocab-card-tag"
            style={getColorStyle(tag.color)}
            title={tag.name}
          >
            {tag.name}
          </span>
        ))}
      </span>
    );
  }

  const isDetailOpen = selectedId != null;

  function renderCustomTagChips() {
    return tags.map((tag) => {
      if (confirmDeleteTagId === tag.id) {
        return (
          <span key={tag.id} className="vocab-chip-confirm" role="alert">
            <span>刪除「{tag.name}」？</span>

            <button
              type="button"
              className="vocab-chip-confirm-delete"
              onClick={() => handleConfirmDeleteTag(tag)}
            >
              刪除
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteTagId(null)}
            >
              取消
            </button>
          </span>
        );
      }

      return (
        <span
          key={tag.id}
          className="vocab-custom-chip-wrap"
          style={{ color: getColorStyle(tag.color).color }}
        >
          <button
            type="button"
            className={`vocab-filter-chip vocab-custom-chip ${isCustomActive(tag.id) ? "is-active" : ""} ${dragOverTagId === tag.id ? "is-drop-over" : ""}`}
            style={getColorStyle(tag.color)}
            title="點擊篩選，或把單字拖曳到這裡"
            onClick={() => handleToggleCustom(tag.id)}
            onDragOver={(event) => handleTagDragOver(event, tag.id)}
            onDragLeave={(event) => handleTagDragLeave(event, tag.id)}
            onDrop={(event) => handleTagDrop(event, tag)}
          >
            {tag.name}

            {(customTagCounts.get(tag.id) ?? 0) > 0 && (
              <span className="vocab-filter-count">
                {customTagCounts.get(tag.id)}
              </span>
            )}
          </button>

          <button
            type="button"
            className="vocab-chip-delete"
            aria-label={`刪除標籤 ${tag.name}`}
            title="刪除標籤"
            onClick={() => setConfirmDeleteTagId(tag.id)}
          >
            <X size={10} strokeWidth={2.6} />
          </button>
        </span>
      );
    });
  }

  function renderTagAdder() {
    return (
      <div className="vocab-tag-add-wrap">
        <button
          ref={tagButtonRef}
          type="button"
          className="vocab-tag-add"
          aria-label="新增標籤"
          title="新增標籤"
          onClick={() =>
            isTagPopoverOpen ? setIsTagPopoverOpen(false) : openTagPopover()
          }
        >
          <Plus size={13} strokeWidth={2.2} />
          標籤
        </button>

        {isTagPopoverOpen && (
          <div
            className="vocab-tag-popover"
            ref={tagPopoverRef}
            role="dialog"
            aria-label="新增標籤"
          >
            <form onSubmit={handleCreateTagSubmit}>
              <label className="vocab-tag-popover-label" htmlFor="new-tag-name">
                新標籤
              </label>

              <input
                id="new-tag-name"
                ref={tagInputRef}
                className="vocab-tag-popover-input"
                value={newTagName}
                placeholder="輸入標籤名稱"
                maxLength={100}
                onChange={(event) => setNewTagName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setIsTagPopoverOpen(false);
                    setTagError("");
                  }
                }}
              />

              <div className="vocab-tag-colors" role="group" aria-label="標籤顏色">
                {CREATABLE_COLORS.map((color) => (
                  <button
                    key={color.id}
                    type="button"
                    className={`vocab-tag-color ${newTagColor === color.id ? "is-selected" : ""}`}
                    style={{
                      background: color.background,
                      borderColor: color.border,
                    }}
                    aria-label={color.label}
                    title={color.label}
                    onClick={() => setNewTagColor(color.id)}
                  />
                ))}
              </div>

              <TagLanguageField
                language={language}
                appliesEn={newTagAppliesEn}
                appliesJa={newTagAppliesJa}
                onChange={({ appliesEn, appliesJa }) => {
                  setNewTagAppliesEn(appliesEn);
                  setNewTagAppliesJa(appliesJa);
                }}
              />

              {tagError && (
                <p className="vocab-tag-error" role="alert">
                  {tagError}
                </p>
              )}

              <div className="vocab-tag-popover-actions">
                <button
                  type="button"
                  className="vocab-tag-cancel"
                  onClick={() => setIsTagPopoverOpen(false)}
                >
                  取消
                </button>

                <button
                  type="submit"
                  className="vocab-tag-submit"
                  disabled={isCreatingTag || !newTagName.trim()}
                >
                  {isCreatingTag ? "建立中…" : "建立"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`vocab-panel ${isDetailOpen ? "has-split" : ""}`}>
      <div className="vocab-panel-toolbar">
        <SearchBar
          value={keyword}
          onChange={setKeyword}
          placeholder="搜尋單字、讀音或解釋…"
          ariaLabel="搜尋單字"
        />

        <div className="vocab-toolbar-actions">
          <div className="vocab-view-toggle" role="group" aria-label="檢視方式">
            <button
              type="button"
              className={viewMode === "list" ? "is-active" : ""}
              aria-label="清單檢視"
              aria-pressed={viewMode === "list"}
              title="清單檢視"
              onClick={() => setViewMode("list")}
            >
              <LayoutGrid size={17} strokeWidth={1.8} />
            </button>

            <button
              type="button"
              className={viewMode === "groups" ? "is-active" : ""}
              aria-label="分組檢視"
              aria-pressed={viewMode === "groups"}
              title="分組檢視"
              onClick={() => setViewMode("groups")}
            >
              <List size={17} strokeWidth={1.8} />
            </button>
          </div>

          <button
            type="button"
            className="vocab-toolbar-button"
            onClick={() => setIsImportOpen(true)}
          >
            匯入
          </button>
        </div>
      </div>

      <div className="vocab-panel-controls">
        <div
          className={`vocab-filter-bar ${isDraggingEntry ? "is-drag-active" : ""}`}
        >
          <button
            type="button"
            className={`vocab-filter-chip ${visibleFilter === null ? "is-active" : ""}`}
            onClick={() => setActiveFilter(null)}
          >
            全部
          </button>

          {DERIVED_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`vocab-filter-chip ${isDerivedActive(tag) ? "is-active" : ""}`}
              style={getTagColorStyle(tagColors, tag)}
              title="依使用頻度自動分類"
              onClick={() => handleToggleDerived(tag)}
            >
              {tag}
            </button>
          ))}

          {!isDetailOpen && tags.length > 0 && (
            <span className="vocab-filter-divider" aria-hidden="true" />
          )}

          {!isDetailOpen && renderCustomTagChips()}

          {!isDetailOpen && renderTagAdder()}
        </div>
      </div>

      {filteredEntries.length > 0 && viewMode === "groups" && (
        <div className="vocab-groups" ref={groupsRef}>
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);

            return (
              <section key={group.key} className="vocab-group">
                <button
                  type="button"
                  className="vocab-group-header"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleGroup(group.key)}
                >
                  <ChevronDown
                    size={16}
                    className={`vocab-group-caret ${isCollapsed ? "is-collapsed" : ""}`}
                    aria-hidden="true"
                  />

                  <span
                    className="vocab-group-chip"
                    style={
                      group.tag
                        ? getColorStyle(group.tag.color)
                        : getTagColorStyle(tagColors, group.label)
                    }
                  >
                    {group.label}
                  </span>

                  <span className="vocab-group-count">
                    {group.list.length} 個單字
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="vocab-group-body">
                    {group.list.map((entry) => {
                      const frequency = getFrequencyBucket(
                        entry.frequencyRating
                      );

                      return (
                        <div
                          key={entry.id}
                          data-entry-id={entry.id}
                          className={`vocab-group-row ${selectedId === entry.id ? "selected" : ""
                            }`}
                        >
                          <span
                            className="vocab-drag-handle"
                            draggable
                            title="拖曳到標籤"
                            aria-hidden="true"
                            onDragStart={(event) =>
                              handleEntryDragStart(event, entry)
                            }
                            onDragEnd={handleEntryDragEnd}
                          >
                            <GripVertical size={13} strokeWidth={2} />
                          </span>

                          <button
                            type="button"
                            className="vocab-group-row-select"
                            aria-current={
                              selectedId === entry.id ? "true" : undefined
                            }
                            onClick={() => onSelect(entry)}
                          >
                            <span className="vocab-group-row-term">
                              {entry.term}
                            </span>

                            <span className="vocab-group-row-meta">
                              {formatPartOfSpeech(
                                entry.language,
                                entry.partOfSpeech
                              )}
                            </span>

                            {renderEntryTags(entry, "vocab-group-row-tags")}
                          </button>

                          <button
                            type="button"
                            className="vocab-tag-button"
                            aria-label={`設定 ${entry.term} 的標籤`}
                            title="設定標籤"
                            onClick={(event) => openTagPicker(event, entry)}
                          >
                            <Tag size={13} strokeWidth={1.8} />
                          </button>

                          {frequency && (
                            <span
                              className={`vocab-card-freq ${frequency.className}`}
                              title={`${frequency.label}（頻度 ${entry.frequencyRating}）`}
                            >
                              <i />
                              {entry.frequencyRating}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {filteredEntries.length > 0 && viewMode === "list" && (
        <div className="vocab-grid" role="list" ref={gridRef}>
          {filteredEntries.map((entry) => {
            const frequency = getFrequencyBucket(entry.frequencyRating);

            return (
              <div
                key={entry.id}
                role="listitem"
                data-entry-id={entry.id}
                data-language={entry.language}
                className={`vocab-card ${selectedId === entry.id ? "selected" : ""
                  }`}
              >
                <span
                  className="vocab-drag-handle vocab-card-drag"
                  draggable
                  title="拖曳到標籤"
                  aria-hidden="true"
                  onDragStart={(event) =>
                    handleEntryDragStart(event, entry)
                  }
                  onDragEnd={handleEntryDragEnd}
                >
                  <GripVertical size={13} strokeWidth={2} />
                </span>

                <button
                  type="button"
                  className="vocab-card-select"
                  aria-current={selectedId === entry.id ? "true" : undefined}
                  onClick={() => onSelect(entry)}
                >
                  <span className="vocab-card-term">
                    {entry.term}

                    {entry.language === "ja" &&
                      entry.pronunciation &&
                      entry.pronunciation !== entry.term && (
                        <span className="vocab-card-reading">
                          {entry.pronunciation}
                        </span>
                      )}
                  </span>

                  <span className="vocab-card-meta">
                    {(entry.partOfSpeech ?? []).length > 0 && (
                      <span className="vocab-card-pos">
                        {formatPartOfSpeech(
                          entry.language,
                          entry.partOfSpeech
                        )}
                      </span>
                    )}

                    {frequency && (
                      <span
                        className={`vocab-card-freq ${frequency.className}`}
                        title={`${frequency.label}（頻度 ${entry.frequencyRating}）`}
                      >
                        <i />
                        {entry.frequencyRating}
                      </span>
                    )}

                    <span className="vocab-card-meta-end">
                      {renderEntryTags(entry, "vocab-card-tags")}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  className="vocab-tag-button vocab-card-tag-button"
                  aria-label={`設定 ${entry.term} 的標籤`}
                  title="設定標籤"
                  onClick={(event) => openTagPicker(event, entry)}
                >
                  <Tag size={13} strokeWidth={1.8} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {filteredEntries.length === 0 && (
        <div className="list-empty">
          <p>找不到符合的單字，試試其他關鍵字。</p>
        </div>
      )}

      {isDetailOpen && (
        <div className="vocab-tag-footer">
          {renderCustomTagChips()}
          {renderTagAdder()}
        </div>
      )}

      {pickerEntry && pickerRect && (
        <TagPicker
          anchorRect={pickerRect}
          language={pickerEntry.language}
          tags={tags}
          attachedIds={(pickerEntry.tags ?? []).map((tag) => tag.id)}
          onToggle={handleToggleEntryTag}
          onCreate={(name, color, applies) =>
            onCreateTag(name, color, applies)
          }
          onDelete={handleDeleteTagFromPicker}
          onClose={closeTagPicker}
        />
      )}

      {isImportOpen && (
        <div className="vocab-import-overlay" onClick={closeImportModal}>
          <div
            className="vocab-import-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="批次匯入"
            onClick={(event) => event.stopPropagation()}
          >
            <h3>批次匯入</h3>

            <p className="vocab-import-hint">
              貼上單字 JSON 陣列（欄位與「新增單字」相同，語言會自動代入目前頁面）。
              已存在的單字會自動跳過，不影響其他資料。
            </p>

            <textarea
              className="vocab-import-textarea"
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder='[{"term":"persuade","pronunciation":"/pərˈsweɪd/","partOfSpeech":["v."],"chineseExplanation":"說服；勸說。","frequencyRating":4,"etymology":"源自拉丁語 persuadere……","collocations":[{"phrase":"persuade someone to do something","explanation":"說服某人做某事"}],"examples":[{"sentence":"I finally persuaded him to come with us.","translation":"我終於說服他跟我們一起來了。"}],"usageNotes":"……"}]'
            />

            {importError && (
              <p className="vocab-import-error" role="alert">
                {importError}
              </p>
            )}

            {importResult && (
              <p className="vocab-import-result">
                匯入完成：新增 {importResult.created} 筆
                {importResult.skipped.length > 0 &&
                  `，跳過 ${importResult.skipped.length} 筆（${importResult.skipped.join("、")}）`}
                。
                {importResult.failed.length > 0 &&
                  ` 失敗 ${importResult.failed.length} 筆：${importResult.failed.join("；")}`}
              </p>
            )}

            <div className="vocab-import-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeImportModal}
              >
                關閉
              </button>

              <button
                type="button"
                className="primary-button"
                disabled={isImporting}
                onClick={handleImportSubmit}
              >
                {isImporting ? "匯入中…" : "開始匯入"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default VocabularyList;
