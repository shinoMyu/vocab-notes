import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { createNote, deleteNote, getNote, updateNote } from "../../api/notes";
import NotePageStatus from "../../components/NotePageStatus";
import NoteEditor from "../../components/NoteEditor";
import LeaveConfirmDialog from "../../components/NoteEditor/LeaveConfirmDialog";
import { isNumericNoteId } from "../../utils/noteUtils";
import {
  PROGRAMMING_CATEGORIES,
  createProgrammingDraft,
  createProgrammingDraftFromState,
  getCategoryTone,
  normalizeProgrammingNote,
  toProgrammingNotePayload,
} from "./noteData";

function ProgrammingNotePage({ noteId }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isNew = noteId === "new";
  // 舊版網址使用字串 id，直接視為找不到，不送出必定失敗的請求
  const isInvalidId = !isNew && !isNumericNoteId(noteId);

  const [savedNote, setSavedNote] = useState(null);
  const [draft, setDraft] = useState(() =>
    isNew ? createProgrammingDraftFromState(location.state) : null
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

        const note = normalizeProgrammingNote(data);

        setSavedNote(note);
        setDraft(createProgrammingDraft(note));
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

    if (!draft.title.trim()) {
      setError("請先輸入筆記標題，再儲存筆記。");
      return null;
    }

    try {
      const payload = toProgrammingNotePayload(draft);
      const response = isNew
        ? await createNote(payload)
        : await updateNote(draft.id, payload);
      const saved = normalizeProgrammingNote(response);

      setSavedNote(saved);
      setDraft(createProgrammingDraft(saved));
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
        navigate(`/programming/${saved.id}`, { replace: true });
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
      setDraft(createProgrammingDraft(savedNote));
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

    navigate("/programming");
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
      navigate("/programming");
    } finally {
      setIsSaving(false);
    }
  }

  function handleDiscardAndLeave() {
    setIsLeaveConfirmOpen(false);
    navigate("/programming");
  }

  function handleDiscardEdit() {
    exitEditMode();
  }

  async function handleDelete() {
    if (!draft?.id || isSaving) return;

    setIsSaving(true);

    try {
      await deleteNote(draft.id);
      navigate("/programming", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <NotePageStatus variant="note" status="loading" />;
  }

  if (loadError) {
    return (
      <NotePageStatus
        variant="note"
        status="error"
        errorMessage={loadError}
        backTo="/programming"
        backLabel="回到程式筆記"
        onReload={handleReload}
      />
    );
  }

  if (isNotFound || !draft) {
    return (
      <NotePageStatus
        variant="note"
        status="not-found"
        backTo="/programming"
        backLabel="回到程式筆記"
      />
    );
  }

  const meta = (
    <div className="note-meta">
      <div className="note-meta-group note-meta-grow">
        <span className="note-meta-label">分類</span>

        <div className="note-category-options">
          {PROGRAMMING_CATEGORIES.map((category) => {
            const isActive = draft.categories.includes(category);

            if (!isEditing) {
              if (!isActive) return null;

              return (
                <span
                  key={category}
                  className={`note-category-chip note-category-chip-view note-tone-${getCategoryTone(category)} is-active`}
                >
                  {category}
                </span>
              );
            }

            return (
              <button
                key={category}
                type="button"
                className={`note-category-chip note-tone-${getCategoryTone(category)} ${isActive ? "is-active" : ""}`}
                aria-pressed={isActive}
                onClick={() => {
                  const categories = isActive
                    ? draft.categories.filter((item) => item !== category)
                    : [...draft.categories, category];

                  updateDraft({ categories });
                }}
              >
                {category}
              </button>
            );
          })}

          {!isEditing && draft.categories.length === 0 && (
            <span className="note-category-empty">未分類</span>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="note-page">
      {error && (
        <div className="note-error" role="alert">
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

      <div className="note-page-surface">
        <NoteEditor
          key={editorKey}
          draft={draft}
          mode={isNew ? "create" : "note"}
          isEditing={isEditing}
          isDirty={isDirty}
          onChange={updateDraft}
          onSave={handleSave}
          onDelete={handleDelete}
          onEdit={() => setIsEditing(true)}
          onCancel={handleCancelEdit}
          onBack={handleBack}
          backLabel="程式筆記"
          titleLabel="筆記標題"
          titlePlaceholder="輸入技術主題，例如「React useEffect」"
          contentPlaceholder="寫下重點、做法、範例程式碼，或踩過的坑…"
          proseLabel="程式筆記內容"
          meta={meta}
        />
      </div>

      {isLeaveConfirmOpen && (
        <LeaveConfirmDialog
          mode={confirmMode}
          onCancel={() => setIsLeaveConfirmOpen(false)}
          onDiscard={handleDiscardAndLeave}
          onSaveAndLeave={handleSaveAndLeave}
          onDiscardEdit={handleDiscardEdit}
        />
      )}
    </div>
  );
}

function NoteRoute() {
  const { noteId } = useParams();

  return <ProgrammingNotePage key={noteId} noteId={noteId} />;
}

export default NoteRoute;
