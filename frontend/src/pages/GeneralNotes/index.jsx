import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";

import {
  createNote,
  deleteNote,
  getNotes,
  updateNote as updateNoteRequest,
} from "../../api/notes";
import LoadErrorState from "../../components/LoadErrorState";
import SearchBar from "../../components/SearchBar";
import SortMenu from "../../components/SortMenu";
import useNoteSort from "../../hooks/useNoteSort";
import {
  formatUpdatedAt,
  sortNotes,
} from "../../utils/noteUtils";
import {
  GENERAL_NOTE_DEFAULT_TITLE,
  normalizeGeneralNote,
  toGeneralNotePayload,
} from "./noteData";

import "./index.css";

// 卡片是邊打邊存，用 debounce 合併連續輸入，避免每個字都送一次請求
const SAVE_DELAY = 700;
const RETRY_DELAY = 3000;
const MAX_RETRIES = 3;

function GeneralNotes() {
  const location = useLocation();
  const focusNoteId = location.state?.focusNoteId ?? null;
  const handledFocusRef = useRef("");

  const [notes, setNotes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [keyword, setKeyword] = useState("");
  const { sortKey, sortDirection, sortMenuProps } = useNoteSort();
  const [confirmingId, setConfirmingId] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  const notesRef = useRef([]);
  const timersRef = useRef(new Map());
  const pendingRef = useRef(new Map());
  const inFlightRef = useRef(new Map());
  const retryCountsRef = useRef(new Map());
  const deletingIdsRef = useRef(new Set());
  const isAddingRef = useRef(false);

  function applyNotes(nextNotes) {
    notesRef.current = nextNotes;
    setNotes(nextNotes);
  }

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: "GENERAL" })
      .then((data) => {
        if (cancelled) return;

        applyNotes(
          data
            .map(normalizeGeneralNote)
            .filter((note) => note.parentId == null)
        );
        setLoadError("");
      })
      .catch((requestError) => {
        if (cancelled) return;

        applyNotes([]);
        setLoadError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  // 離開頁面時把還沒送出的變更補送一次
  useEffect(() => {
    const timers = timersRef.current;
    const pending = pendingRef.current;
    const inFlight = inFlightRef.current;

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();

      pending.forEach((note) => {
        if (inFlight.get(note.id) === note) return;
        updateNoteRequest(note.id, toGeneralNotePayload(note)).catch(() => {});
      });
      pending.clear();
      inFlight.clear();
    };
  }, []);

  function trackSave(action) {
    setPendingSaves((count) => count + 1);

    return action.finally(() => {
      setPendingSaves((count) => Math.max(0, count - 1));
    });
  }

  function clearTimer(id) {
    const timers = timersRef.current;
    const timer = timers.get(id);

    if (timer !== undefined) {
      clearTimeout(timer);
      timers.delete(id);
    }
  }

  function queueSave(note, delay) {
    clearTimer(note.id);

    timersRef.current.set(
      note.id,
      setTimeout(() => {
        timersRef.current.delete(note.id);
        saveNote(pendingRef.current.get(note.id) ?? note);
      }, delay)
    );
  }

  function saveNote(note) {
    if (!note || deletingIdsRef.current.has(note.id)) return;

    // 同一筆同時只送一個請求，避免較慢的舊請求覆蓋較新的內容
    if (inFlightRef.current.has(note.id)) return;

    inFlightRef.current.set(note.id, note);

    trackSave(updateNoteRequest(note.id, toGeneralNotePayload(note)))
      .then((response) => {
        if (deletingIdsRef.current.has(note.id)) return;
        if (!notesRef.current.some((item) => item.id === note.id)) return;

        const saved = normalizeGeneralNote(response);

        applyNotes(
          notesRef.current.map((item) =>
            item.id === saved.id
              ? { ...item, updatedAt: saved.updatedAt }
              : item
          )
        );

        if (pendingRef.current.get(note.id) === note) {
          pendingRef.current.delete(note.id);
          retryCountsRef.current.delete(note.id);
          setSaveError("");
        }
      })
      .catch((requestError) => {
        if (deletingIdsRef.current.has(note.id)) return;
        if (!notesRef.current.some((item) => item.id === note.id)) return;

        setSaveError(
          `「${note.title || GENERAL_NOTE_DEFAULT_TITLE}」儲存失敗：${requestError.message}`
        );

        const attempts = (retryCountsRef.current.get(note.id) ?? 0) + 1;

        if (attempts <= MAX_RETRIES) {
          retryCountsRef.current.set(note.id, attempts);

          if (!timersRef.current.has(note.id)) {
            queueSave(pendingRef.current.get(note.id) ?? note, RETRY_DELAY);
          }
        }
      })
      .finally(() => {
        inFlightRef.current.delete(note.id);

        if (deletingIdsRef.current.has(note.id)) return;

        const latest = pendingRef.current.get(note.id);

        // 儲存期間又有新編輯，且沒有排定的 timer 時立刻續送最新版本
        if (latest && latest !== note && !timersRef.current.has(note.id)) {
          saveNote(latest);
        }
      });
  }

  function scheduleSave(note) {
    pendingRef.current.set(note.id, note);
    retryCountsRef.current.delete(note.id);
    queueSave(note, SAVE_DELAY);
  }

  function updateNoteField(id, patch) {
    const current = notesRef.current.find((note) => note.id === id);

    if (!current) return;

    const updated = { ...current, ...patch };

    applyNotes(
      notesRef.current.map((note) => (note.id === id ? updated : note))
    );
    scheduleSave(updated);
  }

  async function addNote() {
    if (isAddingRef.current) return;

    isAddingRef.current = true;
    setIsAdding(true);
    setSaveError("");

    try {
      const created = normalizeGeneralNote(
        await trackSave(createNote(toGeneralNotePayload({ title: "", content: "" })))
      );

      applyNotes([created, ...notesRef.current]);
      setFocusId(created.id);
      setConfirmingId(null);
    } catch (requestError) {
      setSaveError(`新增筆記失敗：${requestError.message}`);
    } finally {
      isAddingRef.current = false;
      setIsAdding(false);
    }
  }

  async function removeNote(id) {
    const pendingNote = pendingRef.current.get(id);

    deletingIdsRef.current.add(id);
    clearTimer(id);
    pendingRef.current.delete(id);
    retryCountsRef.current.delete(id);
    setSaveError("");

    try {
      await trackSave(deleteNote(id));

      deletingIdsRef.current.delete(id);
      inFlightRef.current.delete(id);
      applyNotes(notesRef.current.filter((note) => note.id !== id));
      setConfirmingId(null);
    } catch (requestError) {
      deletingIdsRef.current.delete(id);

      // 刪除失敗時把尚未儲存的變更重新排入儲存，避免遺失
      if (
        pendingNote &&
        notesRef.current.some((note) => note.id === id)
      ) {
        scheduleSave(pendingNote);
      }

      setSaveError(`刪除筆記失敗：${requestError.message}`);
    }
  }

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((token) => token + 1);
  }

  const normalizedKeyword = keyword.trim().toLowerCase();

  const visibleNotes = sortNotes(
    notes.filter((note) => {
      if (!normalizedKeyword) return true;

      return `${note.title} ${note.content}`
        .toLowerCase()
        .includes(normalizedKeyword);
    }),
    sortKey,
    sortDirection
  );

  // 從首頁檢索結果跳過來時，捲動到對應卡片並聚焦標題
  useEffect(() => {
    if (!focusNoteId) return;

    const focusKey = `${location.key}:${focusNoteId}`;

    if (handledFocusRef.current === focusKey) return;

    const target = document.getElementById(`general-note-${focusNoteId}`);

    if (!target) return;

    handledFocusRef.current = focusKey;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.querySelector(".general-note-title")?.focus({ preventScroll: true });
  }, [focusNoteId, location.key, notes]);

  const saveState = saveError
    ? saveError
    : pendingSaves > 0
      ? "儲存中…"
      : "已自動儲存";

  return (
    <div className="general-notes">
      <header className="general-notes-heading">
        <div className="general-notes-heading-info">
          <p className="general-notes-eyebrow">GENERAL NOTES</p>

          <h1>一般筆記</h1>
        </div>

        <button
          type="button"
          className="note-button-primary"
          disabled={isAdding}
          onClick={addNote}
        >
          <Plus size={16} strokeWidth={2} />
          {isAdding ? "新增中…" : "新增筆記"}
        </button>
      </header>

      <div className="general-notes-toolbar">
        <div className="general-notes-search">
          <SearchBar
            value={keyword}
            onChange={setKeyword}
            placeholder="搜尋標題或內容…"
            ariaLabel="搜尋一般筆記"
            onSubmit={(value) => setKeyword(value)}
          />
        </div>

        {!isLoading && !loadError && notes.length > 0 && (
          <span className="general-notes-count">
            共 {notes.length} 篇筆記
          </span>
        )}

        <div className="general-notes-toolbar-meta">
          {notes.length > 0 && <SortMenu {...sortMenuProps} />}

          <span
            className={`general-notes-autosave ${saveError ? "is-error" : ""}`}
            role={saveError ? "alert" : undefined}
          >
            {saveState}
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="general-notes-empty">
          <p>正在載入一般筆記…</p>
        </div>
      ) : loadError ? (
        <LoadErrorState
          title="無法載入一般筆記"
          message={loadError}
          onRetry={handleReload}
        />
      ) : notes.length === 0 ? (
        <div className="general-notes-empty">
          <p>還沒有任何筆記。記錄一個想法或待辦吧。</p>

          <button
            type="button"
            className="note-button-primary"
            disabled={isAdding}
            onClick={addNote}
          >
            {isAdding ? "新增中…" : "新增第一篇筆記"}
          </button>
        </div>
      ) : visibleNotes.length === 0 ? (
        <div className="general-notes-empty">
          <p>沒有符合的筆記，試試其他關鍵字。</p>

          <button type="button" onClick={() => setKeyword("")}>
            清除搜尋
          </button>
        </div>
      ) : (
        <div className="general-notes-list">
          {visibleNotes.map((note) => (
            <article
              className="general-note-card"
              id={`general-note-${note.id}`}
              key={note.id}
            >
              <div className="general-note-card-top">
                <input
                  className="general-note-title"
                  type="text"
                  value={note.title}
                  placeholder={GENERAL_NOTE_DEFAULT_TITLE}
                  aria-label="筆記標題"
                  autoFocus={note.id === focusId}
                  spellCheck={false}
                  onChange={(event) =>
                    updateNoteField(note.id, { title: event.target.value })
                  }
                />

                <span className="general-note-time">
                  {formatUpdatedAt(note.updatedAt)}
                </span>

                {confirmingId === note.id ? (
                  <div className="general-note-delete-confirm">
                    <span>確定刪除？</span>

                    <button
                      type="button"
                      className="general-note-delete"
                      onClick={() => removeNote(note.id)}
                    >
                      刪除
                    </button>

                    <button
                      type="button"
                      className="general-note-cancel"
                      onClick={() => setConfirmingId(null)}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="general-note-delete-trigger"
                    aria-label="刪除筆記"
                    title="刪除筆記"
                    onClick={() => setConfirmingId(note.id)}
                  >
                    <Trash2 size={15} strokeWidth={1.8} />
                  </button>
                )}
              </div>

              <textarea
                className="general-note-body"
                value={note.content}
                rows={3}
                placeholder="寫下想法、清單或待辦…"
                aria-label={`${note.title || "未命名筆記"}的內容`}
                spellCheck={false}
                onChange={(event) =>
                  updateNoteField(note.id, { content: event.target.value })
                }
              />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default GeneralNotes;
