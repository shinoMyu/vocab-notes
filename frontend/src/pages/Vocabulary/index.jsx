import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import VocabularyList from "./components/VocabularyList";
import VocabularyDetail from "./components/VocabularyDetail";
import VocabularyForm from "./components/VocabularyForm";

import {
  createVocabulary,
  deleteVocabulary,
  getVocabulary,
  updateVocabulary,
} from "../../api/vocabulary";
import { attachTag, createTag, deleteTag, detachTag, getTags } from "../../api/tags";
import { loadTagColors } from "./tagUtils";
import {
  getLanguageMeta,
  loadSortPreference,
  saveSortPreference,
  sortEntries,
} from "./vocabularyMeta";

import "./index.css";

function toRequest(formData, language) {
  return {
    language,
    term: formData.term,
    chineseExplanation: formData.chineseExplanation,
    pronunciation: formData.pronunciation,
    partOfSpeech: formData.partOfSpeech,
    frequencyRating: formData.frequencyRating,
    etymology: formData.etymology,
    usageNotes: formData.usageNotes,
    katakana: formData.katakana,
    counterpartTerms: formData.counterpartTerms,
    inflections: formData.inflections,
    collocations: formData.collocations,
    examples: formData.examples,
  };
}

function VocabularyWorkspace({ language, initialEntryId, initialEntryTerm }) {
  const navigate = useNavigate();
  const meta = getLanguageMeta(language);
  const hasResolvedInitialTerm = useRef(false);

  const [entries, setEntries] = useState([]);
  const [tags, setTags] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [pageMode, setPageMode] = useState(
    initialEntryId ? "detail" : "list"
  );
  const [selectedId, setSelectedId] = useState(initialEntryId);
  const [isListHidden, setIsListHidden] = useState(false);
  const [isWideViewport, setIsWideViewport] = useState(
    () => window.matchMedia("(min-width: 1200px)").matches
  );
  const [isSaving, setIsSaving] = useState(false);
  const [sortPreference] = useState(loadSortPreference);
  const [sortKey, setSortKey] = useState(sortPreference.key);
  const [sortDirection, setSortDirection] = useState(sortPreference.direction);
  const [tagColors] = useState(loadTagColors);
  const detailPanelRef = useRef(null);

  useEffect(() => {
    saveSortPreference(sortKey, sortDirection);
  }, [sortKey, sortDirection]);

  // 寬螢幕固定顯示列表，不提供收合，避免詳情被拉到整頁寬
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1200px)");

    function handleChange(event) {
      setIsWideViewport(event.matches);

      if (event.matches) {
        setIsListHidden(false);
      }
    }

    query.addEventListener("change", handleChange);

    return () => query.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    getVocabulary(language)
      .then((data) => {
        if (cancelled) return;

        setEntries(data);
        setLoadError("");

        if (
          !initialEntryId &&
          initialEntryTerm &&
          !hasResolvedInitialTerm.current
        ) {
          hasResolvedInitialTerm.current = true;

          const match = data.find(
            (entry) =>
              entry.term.toLowerCase() === initialEntryTerm.toLowerCase()
          );

          if (match) {
            setSelectedId(match.id);
            setPageMode("detail");
          } else {
            setActionError(
              `單字庫找不到「${initialEntryTerm}」，可能尚未新增或拼字不同。`
            );
          }
        }
      })
      .catch((requestError) => {
        if (cancelled) return;

        setEntries([]);
        setLoadError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    language,
    reloadToken,
    initialEntryId,
    initialEntryTerm,
  ]);

  async function handleCreateTag(name, color, applies) {
    const created = await createTag({ name, color, ...applies });

    setTags((previous) =>
      [...previous, created].sort((a, b) => a.name.localeCompare(b.name))
    );

    return created;
  }

  // 拖到標籤上時先更新畫面，API 失敗再回滾
  async function handleAttachTag(entryId, tag) {
    const entry = entries.find((item) => item.id === entryId);

    if (!entry || (entry.tags ?? []).some((item) => item.id === tag.id)) {
      return;
    }

    setActionError("");
    setEntries((previous) =>
      previous.map((item) =>
        item.id === entryId
          ? { ...item, tags: [...(item.tags ?? []), tag] }
          : item
      )
    );

    try {
      await attachTag(entryId, tag.id);
    } catch (requestError) {
      setEntries((previous) =>
        previous.map((item) =>
          item.id === entryId
            ? {
                ...item,
                tags: (item.tags ?? []).filter(
                  (current) => current.id !== tag.id
                ),
              }
            : item
        )
      );
      setActionError(requestError.message);
    }
  }

  // 移除標籤：先更新畫面，API 失敗再補回
  async function handleDetachTag(entryId, tag) {
    const entry = entries.find((item) => item.id === entryId);

    if (!entry || !(entry.tags ?? []).some((item) => item.id === tag.id)) {
      return;
    }

    setActionError("");
    setEntries((previous) =>
      previous.map((item) =>
        item.id === entryId
          ? {
              ...item,
              tags: (item.tags ?? []).filter(
                (current) => current.id !== tag.id
              ),
            }
          : item
      )
    );

    try {
      await detachTag(entryId, tag.id);
    } catch (requestError) {
      setEntries((previous) =>
        previous.map((item) =>
          item.id === entryId
            ? { ...item, tags: [...(item.tags ?? []), tag] }
            : item
        )
      );
      setActionError(requestError.message);
    }
  }

  // 刪除整個標籤，同時清掉所有單字上的關聯
  async function handleDeleteTag(tag) {
    setActionError("");

    try {
      await deleteTag(tag.id);

      setTags((previous) =>
        previous.filter((item) => item.id !== tag.id)
      );

      setEntries((previous) =>
        previous.map((item) => ({
          ...item,
          tags: (item.tags ?? []).filter(
            (current) => current.id !== tag.id
          ),
        }))
      );
    } catch (requestError) {
      setActionError(requestError.message);
      throw requestError;
    }
  }

  useEffect(() => {
    let cancelled = false;

    getTags(language)
      .then((data) => {
        if (!cancelled) setTags(data);
      })
      .catch(() => {
        // 標籤載入失敗不影響單字列表，新增時會再顯示錯誤
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  // 列表與鍵盤切換共用同一份排序結果，避免兩邊順序不一致
  const sortedEntries = useMemo(
    () => sortEntries(entries, sortKey, language, sortDirection),
    [entries, sortKey, language, sortDirection]
  );

  const selectedEntry =
    sortedEntries.find((entry) => entry.id === selectedId) || null;

  const selectedIndex = selectedEntry
    ? sortedEntries.findIndex((entry) => entry.id === selectedEntry.id)
    : -1;

  const prevEntry = selectedIndex > 0 ? sortedEntries[selectedIndex - 1] : null;
  const nextEntry =
    selectedIndex >= 0 && selectedIndex < sortedEntries.length - 1
      ? sortedEntries[selectedIndex + 1]
      : null;

  const goToEntry = useCallback((entry) => {
    if (!entry) return;

    setActionError("");
    setSelectedId(entry.id);

    // 換到下一個單字時，若詳情頂端已捲出畫面就拉回來，避免停在上一個單字的段落
    const panel = detailPanelRef.current;

    if (panel) {
      const panelTop = panel.getBoundingClientRect().top + window.scrollY - 16;

      if (window.scrollY > panelTop) {
        window.scrollTo({ top: panelTop });
      }
    }
  }, []);

  // 詳情模式下用左右方向鍵切換上一個／下一個單字
  useEffect(() => {
    if (pageMode !== "detail" || !selectedEntry) return;

    function handleKeyDown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      const target = event.target;

      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }

      if (event.key === "ArrowLeft" && prevEntry) {
        event.preventDefault();
        goToEntry(prevEntry);
      } else if (event.key === "ArrowRight" && nextEntry) {
        event.preventDefault();
        goToEntry(nextEntry);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pageMode, selectedEntry, prevEntry, nextEntry, goToEntry]);

  function handleRetry() {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((value) => value + 1);
  }

  function handleAdd() {
    setActionError("");
    setPageMode("create");
  }

  function handleSelect(entry) {
    if (pageMode === "edit") return;

    setActionError("");

    if (selectedId === entry.id) {
      setSelectedId(null);
      setPageMode("list");
      setIsListHidden(false);
      return;
    }

    setSelectedId(entry.id);
    setPageMode("detail");
  }

  function handleCloseDetail() {
    setSelectedId(null);
    setPageMode("list");
    setIsListHidden(false);
  }

  function handleEdit() {
    if (!selectedEntry) return;

    setActionError("");
    setPageMode("edit");
  }

  function handleOpenCounterpart(counterpart) {
    const term = counterpart?.term?.trim();

    if (!term) return;

    const state = counterpart.id != null && counterpart.id > 0
      ? { entryId: counterpart.id }
      : { entryTerm: term };

    navigate(
      counterpart.language === "ja"
        ? "/vocabulary/japanese"
        : "/vocabulary/english",
      { state }
    );
  }

  function handleCancel() {
    if (pageMode === "edit") {
      setPageMode("detail");
    } else {
      setPageMode("list");
      setIsListHidden(false);
    }
  }

  async function handleSave(formData) {
    if (isSaving) return;

    setIsSaving(true);
    setActionError("");

    try {
      if (pageMode === "create") {
        const savedEntry = await createVocabulary(
          toRequest(formData, language)
        );

        setEntries((previous) => [...previous, savedEntry]);
        setSelectedId(savedEntry.id);
      } else if (selectedEntry) {
        const savedEntry = await updateVocabulary(
          selectedEntry.id,
          toRequest(formData, language)
        );

        setEntries((previous) =>
          previous.map((entry) =>
            entry.id === savedEntry.id ? savedEntry : entry
          )
        );
        setSelectedId(savedEntry.id);
      }

      setPageMode("detail");
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id) {
    setActionError("");

    try {
      await deleteVocabulary(id);

      setEntries((previous) =>
        previous.filter((entry) => entry.id !== id)
      );

      setSelectedId(null);
      setPageMode("list");
      setIsListHidden(false);
    } catch (requestError) {
      setActionError(requestError.message);
    }
  }

  return (
    <div className={`vocabulary-workspace ${pageMode}`}>
      {actionError && (
        <div className="vocabulary-error" role="alert">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError("")}
            aria-label="關閉錯誤訊息"
          >
            ×
          </button>
        </div>
      )}

      {(pageMode === "list" ||
        pageMode === "detail" ||
        pageMode === "edit") && (
        <>
          {/* Page Heading */}
          <header className="vocabulary-page-heading">
            <div className="vocabulary-heading-info">
              <p className="vocabulary-eyebrow">{meta.eyebrow}</p>

              <h1>{meta.title}</h1>

              {!isLoading && !loadError && entries.length > 0 && (
                <span className="vocab-count">
                  共 {entries.length} 個單字
                </span>
              )}
            </div>

            <div className="vocabulary-heading-actions">
              {selectedEntry && !isWideViewport && (
                <button
                  type="button"
                  className={`secondary-button vocabulary-list-toggle ${isListHidden ? "is-compact" : ""}`}
                  onClick={() => setIsListHidden((value) => !value)}
                  aria-controls="vocabulary-browser-sidebar"
                  aria-expanded={!isListHidden}
                  title={isListHidden ? "顯示列表" : "隱藏列表"}
                >
                  {isListHidden ? (
                    <PanelLeftOpen
                      size={16}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  ) : (
                    <PanelLeftClose
                      size={16}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  )}
                  <span className="vocabulary-list-toggle-label">
                    {isListHidden ? "顯示列表" : "隱藏列表"}
                  </span>
                </button>
              )}

              <button
                className="primary-button"
                type="button"
                onClick={handleAdd}
              >
                新增單字
              </button>
            </div>
          </header>

          {/* Content */}
          {isLoading ? (
            <section className="vocabulary-empty">
              <div className="vocabulary-empty-content">
                <span className="vocabulary-empty-label">LOADING</span>
                <p>正在載入單字…</p>
              </div>
            </section>
          ) : loadError ? (
            <section className="vocabulary-empty">
              <div className="vocabulary-empty-content">
                <span className="vocabulary-empty-label">
                  CONNECTION ERROR
                </span>

                <h2>無法載入單字</h2>

                <p>{loadError}</p>

                <button
                  type="button"
                  className="secondary-button vocabulary-retry"
                  onClick={handleRetry}
                >
                  重新載入
                </button>
              </div>
            </section>
          ) : entries.length === 0 ? (
            <section className="vocabulary-empty">
              <div className="vocabulary-empty-content">
                <span className="vocabulary-empty-label">
                  YOUR COLLECTION
                </span>

                <h2>從第一個單字開始</h2>

                <p>
                  目前還沒有收錄任何{meta.name}單字，請點擊右上角「新增單字」，
                  <br/>將新的單字記錄下來，方便查閲與復習。
                </p>
              </div>
            </section>
          ) : (
            <div
              className={`vocabulary-browser ${selectedEntry ? "has-selection" : ""
                } ${selectedEntry && isListHidden ? "list-hidden" : ""}`}
            >
              <section
                className="vocabulary-browser-sidebar"
                id="vocabulary-browser-sidebar"
              >
                <VocabularyList
                  entries={sortedEntries}
                  language={language}
                  selectedId={selectedEntry?.id}
                  tagColors={tagColors}
                  tags={tags}
                  onSelect={handleSelect}
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSortChange={setSortKey}
                  onSortDirectionChange={setSortDirection}
                  onCreateTag={handleCreateTag}
                  onAttachTag={handleAttachTag}
                  onDetachTag={handleDetachTag}
                  onDeleteTag={handleDeleteTag}
                />
              </section>

              {selectedEntry && (
                <section
                  className="vocabulary-browser-content"
                  ref={detailPanelRef}
                >
                  <VocabularyDetail
                    key={selectedEntry.id}
                    entry={selectedEntry}
                    tagColors={tagColors}
                    tags={tags}
                    isEditing={pageMode === "edit"}
                    hasPrev={Boolean(prevEntry)}
                    hasNext={Boolean(nextEntry)}
                    positionIndex={selectedIndex + 1}
                    positionTotal={entries.length}
                    onPrev={() => goToEntry(prevEntry)}
                    onNext={() => goToEntry(nextEntry)}
                    onSave={handleSave}
                    onCancel={handleCancel}
                    onEdit={handleEdit}
                    onOpenCounterpart={handleOpenCounterpart}
                    onDelete={handleDelete}
                    onClose={handleCloseDetail}
                  />
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Create */}
      {pageMode === "create" && (
        <VocabularyForm
          key={language}
          language={language}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      )}

    </div>
  );
}

function Vocabulary() {
  const location = useLocation();

  const language = location.pathname.includes("japanese")
    ? "ja"
    : "en";

  return (
    <VocabularyWorkspace
      key={language}
      language={language}
      initialEntryId={location.state?.entryId ?? null}
      initialEntryTerm={location.state?.entryTerm ?? null}
    />
  );
}

export default Vocabulary;
