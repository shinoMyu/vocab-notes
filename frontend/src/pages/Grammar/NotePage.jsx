import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { createNote, deleteNote, getNote, updateNote } from "../../api/notes";
import NotePageStatus from "../../components/NotePageStatus";
import { isNumericNoteId } from "../../utils/noteUtils";
import GrammarEditor from "./components/GrammarEditor";
import {
  createGrammarDraft,
  normalizeGrammarNote,
} from "./grammarData";

import "./shared.css";
import "./NotePage.css";

function buildNewDraft(locationState) {
  const draft = createGrammarDraft(null);

  if (locationState?.language) {
    draft.language = locationState.language;
  }

  if (locationState?.category) {
    draft.categories = [locationState.category];
  }

  return draft;
}

function GrammarNotePage({ noteId }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isNew = noteId === "new";
  // 舊版網址使用字串 id，直接視為找不到，不送出必定失敗的請求
  const isInvalidId = !isNew && !isNumericNoteId(noteId);

  const [savedNote, setSavedNote] = useState(null);
  const [draft, setDraft] = useState(() =>
    isNew ? buildNewDraft(location.state) : null
  );
  const [isLoading, setIsLoading] = useState(!isNew && !isInvalidId);
  const [loadError, setLoadError] = useState("");
  const [isNotFound, setIsNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [isEditing, setIsEditing] = useState(isNew);
  const [editorKey, setEditorKey] = useState(0);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState("leave");

  useEffect(() => {
    if (isNew || isInvalidId) return undefined;

    let cancelled = false;

    getNote(noteId)
      .then((data) => {
        if (cancelled) return;

        const note = normalizeGrammarNote(data);

        setSavedNote(note);
        setDraft(createGrammarDraft(note));
        setLoadError("");
        setIsNotFound(false);
      })
      .catch((requestError) => {
        if (cancelled) return;

        if (requestError.status === 404) {
          setIsNotFound(true);
        } else {
          setLoadError(requestError.message);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isInvalidId, isNew, noteId, reloadToken]);

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setIsNotFound(false);
    setReloadToken((token) => token + 1);
  }

  function updateDraft(patch) {
    setDraft((previous) => (previous ? { ...previous, ...patch } : previous));
    setIsDirty(true);
    setError("");
  }

  async function commitDraft() {
    if (!draft) return null;

    const title = draft.title.trim();

    if (!title) {
      setError("請先輸入文法標題，再儲存筆記。");
      return null;
    }

    const payload = {
      noteType: "GRAMMAR",
      language: draft.language,
      title,
      categories: draft.categories,
      content: draft.content,
      relatedVocabularyIds: draft.relatedVocab.map((item) => item.id),
    };

    try {
      const response = isNew
        ? await createNote(payload)
        : await updateNote(draft.id, payload);
      const saved = normalizeGrammarNote(response);

      setSavedNote(saved);
      setDraft(createGrammarDraft(saved));
      setIsDirty(false);
      setError("");

      return saved;
    } catch (requestError) {
      setError(requestError.message);

      return null;
    }
  }

  async function handleSave() {
    if (isSaving) return false;

    setIsSaving(true);

    try {
      const saved = await commitDraft();

      if (!saved) return false;

      if (isNew) {
        navigate(`/grammar/${saved.id}`, { replace: true });
      } else {
        setIsEditing(false);
      }

      return true;
    } finally {
      setIsSaving(false);
    }
  }

  function exitEditMode() {
    if (savedNote) {
      setDraft(createGrammarDraft(savedNote));
    }

    setIsDirty(false);
    setIsEditing(false);
    setIsLeaveConfirmOpen(false);
    setConfirmMode("leave");
    setEditorKey((previous) => previous + 1);
  }

  function handleCancelEdit() {
    if (isDirty) {
      setConfirmMode("discard-edit");
      setIsLeaveConfirmOpen(true);
      return;
    }

    exitEditMode();
  }

  function handleBack() {
    if (isDirty) {
      setConfirmMode("leave");
      setIsLeaveConfirmOpen(true);
      return;
    }

    navigate("/grammar");
  }

  async function handleSaveAndLeave() {
    if (isSaving) return;

    setIsSaving(true);

    try {
      const saved = await commitDraft();

      if (!saved) {
        setIsLeaveConfirmOpen(false);
        return;
      }

      setIsLeaveConfirmOpen(false);
      navigate("/grammar");
    } finally {
      setIsSaving(false);
    }
  }

  function handleDiscardAndLeave() {
    setIsLeaveConfirmOpen(false);
    navigate("/grammar");
  }

  function handleDiscardEdit() {
    exitEditMode();
  }

  async function handleDelete() {
    if (!draft?.id || isSaving) return;

    setIsSaving(true);

    try {
      await deleteNote(draft.id);
      navigate("/grammar", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <NotePageStatus variant="grammar" status="loading" />;
  }

  if (loadError) {
    return (
      <NotePageStatus
        variant="grammar"
        status="error"
        errorMessage={loadError}
        backTo="/grammar"
        backLabel="回到文法筆記"
        onReload={handleReload}
      />
    );
  }

  if (isNotFound || !draft) {
    return (
      <NotePageStatus
        variant="grammar"
        status="not-found"
        backTo="/grammar"
        backLabel="回到文法筆記"
      />
    );
  }

  return (
    <div className="grammar-note-page">
      {error && (
        <div className="grammar-error" role="alert">
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="關閉錯誤訊息"
          >
            ×
          </button>
        </div>
      )}

      <div className="grammar-note-surface">
        <GrammarEditor
          key={editorKey}
          draft={draft}
          mode={isNew ? "create" : "note"}
          isEditing={isEditing}
          isDirty={isDirty}
          isSaving={isSaving}
          onChange={updateDraft}
          onSave={handleSave}
          onDelete={handleDelete}
          onEdit={() => setIsEditing(true)}
          onCancel={handleCancelEdit}
          onBack={handleBack}
        />
      </div>

      {isLeaveConfirmOpen && (
        <div
          className="grammar-modal-overlay"
          onClick={() => setIsLeaveConfirmOpen(false)}
        >
          <div
            className="grammar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="grammar-leave-title"
            onClick={(event) => event.stopPropagation()}
          >
            {confirmMode === "discard-edit" ? (
              <>
                <h3 id="grammar-leave-title">放棄未儲存的變更？</h3>

                <p>目前的修改不會被儲存。</p>

                <div className="grammar-modal-actions">
                  <button
                    type="button"
                    className="grammar-button-secondary"
                    onClick={() => setIsLeaveConfirmOpen(false)}
                  >
                    繼續編輯
                  </button>

                  <button
                    type="button"
                    className="grammar-button-secondary"
                    onClick={handleDiscardEdit}
                  >
                    捨棄變更
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 id="grammar-leave-title">尚有未儲存的變更</h3>

                <p>要先儲存目前的內容，還是直接離開？</p>

                <div className="grammar-modal-actions">
                  <button
                    type="button"
                    className="grammar-button-secondary"
                    onClick={() => setIsLeaveConfirmOpen(false)}
                  >
                    取消
                  </button>

                  <button
                    type="button"
                    className="grammar-button-secondary"
                    onClick={handleDiscardAndLeave}
                  >
                    捨棄並離開
                  </button>

                  <button
                    type="button"
                    className="grammar-button-primary"
                    disabled={isSaving}
                    onClick={handleSaveAndLeave}
                  >
                    {isSaving ? "儲存中…" : "儲存並離開"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NoteRoute() {
  const { noteId } = useParams();

  return <GrammarNotePage key={noteId} noteId={noteId} />;
}

export default NoteRoute;
