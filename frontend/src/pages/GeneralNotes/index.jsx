import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import {
  createNote,
  deleteNote,
  getNotes,
  updateNote as updateNoteRequest,
} from "../../api/notes";
import SearchBar from "../../components/SearchBar";
import { formatUpdatedAt } from "../../utils/noteUtils";
import {
  GENERAL_NOTE_DEFAULT_TITLE,
  normalizeGeneralNote,
  toGeneralNotePayload,
} from "./noteData";

import "./index.css";

// 卡片是邊打邊存，用 debounce 合併連續輸入，避免每個字都送一次請求
const SAVE_DELAY = 700;

function GeneralNotes() {
  const [notes, setNotes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [confirmingId, setConfirmingId] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [saveError, setSaveError] = useState("");

  const notesRef = useRef([]);
  const timersRef = useRef(new Map());
  const pendingRef = useRef(new Map());

  function applyNotes(nextNotes) {
    notesRef.current = nextNotes;
    setNotes(nextNotes);
  }

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: "GENERAL" })
      .then((data) => {
        if (cancelled) return;

        applyNotes(data.map(normalizeGeneralNote));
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

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();

      pending.forEach((note) => {
        updateNoteRequest(note.id, toGeneralNotePayload(note)).catch(() => {});
      });
      pending.clear();
    };
  }, []);

  function trackSave(action) {
    setPendingSaves((count) => count + 1);

    return action.finally(() => {
      setPendingSaves((count) => Math.max(0, count - 1));
    });
  }

  function saveNote(note) {
    pendingRef.current.delete(note.id);

    trackSave(
      updateNoteRequest(note.id, toGeneralNotePayload(note))
        .then((response) => {
          const saved = normalizeGeneralNote(response);

          applyNotes(
            notesRef.current.map((item) =>
              item.id === saved.id
                ? { ...item, updatedAt: saved.updatedAt }
                : item
            )
          );
          setSaveError("");
        })
        .catch((requestError) => {
          setSaveError(
            `「${note.title || GENERAL_NOTE_DEFAULT_TITLE}」儲存失敗：${requestError.message}`
          );
        })
    );
  }

  function scheduleSave(note) {
    const timers = timersRef.current;

    clearTimeout(timers.get(note.id));
    pendingRef.current.set(note.id, note);

    timers.set(
      note.id,
      setTimeout(() => {
        timers.delete(note.id);
        saveNote(note);
      }, SAVE_DELAY)
    );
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
    }
  }

  async function removeNote(id) {
    const timers = timersRef.current;

    clearTimeout(timers.get(id));
    timers.delete(id);
    pendingRef.current.delete(id);
    setSaveError("");

    try {
      await trackSave(deleteNote(id));

      applyNotes(notesRef.current.filter((note) => note.id !== id));
      setConfirmingId(null);
    } catch (requestError) {
      setSaveError(`刪除筆記失敗：${requestError.message}`);
    }
  }

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((token) => token + 1);
  }

  const normalizedKeyword = keyword.trim().toLowerCase();

  const visibleNotes = notes.filter((note) => {
    if (!normalizedKeyword) return true;

    return `${note.title} ${note.content}`
      .toLowerCase()
      .includes(normalizedKeyword);
  });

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

          {!isLoading && !loadError && notes.length > 0 && (
            <span className="general-notes-count">
              共 {notes.length} 篇筆記
            </span>
          )}
        </div>

        <button
          type="button"
          className="note-button-primary"
          onClick={addNote}
        >
          <Plus size={16} strokeWidth={2} />
          新增筆記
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

        <span
          className={`general-notes-autosave ${saveError ? "is-error" : ""}`}
          role={saveError ? "alert" : undefined}
        >
          {saveState}
        </span>
      </div>

      {isLoading ? (
        <div className="general-notes-empty">
          <p>正在載入一般筆記…</p>
        </div>
      ) : loadError ? (
        <div className="general-notes-empty" role="alert">
          <p>無法載入一般筆記：{loadError}</p>

          <button type="button" onClick={handleReload}>
            重新載入
          </button>
        </div>
      ) : notes.length === 0 ? (
        <div className="general-notes-empty">
          <p>還沒有任何筆記。記錄一個想法或待辦吧。</p>

          <button
            type="button"
            className="note-button-primary"
            onClick={addNote}
          >
            新增第一篇筆記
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
            <article className="general-note-card" key={note.id}>
              <div className="general-note-card-top">
                <input
                  className="general-note-title"
                  type="text"
                  value={note.title}
                  placeholder="筆記標題"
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
