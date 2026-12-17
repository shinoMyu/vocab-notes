import { useParams } from "react-router-dom";

import NotePageStatus from "../../components/NotePageStatus";
import NoteEditor from "../../components/NoteEditor";
import LeaveConfirmDialog from "../../components/NoteEditor/LeaveConfirmDialog";
import ParentNoteField from "../../components/NoteEditor/ParentNoteField";
import useNotePageState from "../../components/NoteEditor/useNotePageState";
import {
  PROGRAMMING_CATEGORIES,
  createProgrammingDraft,
  createProgrammingDraftFromState,
  getCategoryTone,
  normalizeProgrammingNote,
  toProgrammingNotePayload,
} from "./noteData";

function ProgrammingNotePage({ noteId }) {
  const {
    isNew,
    draft,
    isLoading,
    loadError,
    isNotFound,
    handleReload,
    updateDraft,
    isDirty,
    isSaving,
    error,
    setError,
    isEditing,
    setIsEditing,
    editorKey,
    isLeaveConfirmOpen,
    confirmMode,
    handleCancelLeaveConfirm,
    handleSave,
    handleCancelEdit,
    handleBack,
    handleSaveAndLeave,
    handleDiscardAndLeave,
    handleDiscardEdit,
    handleDelete,
  } = useNotePageState({
    noteId,
    basePath: "/programming",
    normalize: normalizeProgrammingNote,
    createNewDraft: createProgrammingDraftFromState,
    createDraftFromSaved: createProgrammingDraft,
    toPayload: toProgrammingNotePayload,
    titleRequiredMessage: "請先輸入筆記標題，再儲存筆記。",
  });

  if (isLoading) {
    return <NotePageStatus status="loading" />;
  }

  if (loadError) {
    return (
      <NotePageStatus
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

        {isEditing && draft.categories.length > 1 && (
          <div className="note-primary-category">
            <span>主分類</span>

            <div className="note-primary-options">
              {draft.categories.map((category) => {
                const isPrimary = draft.categories[0] === category;

                return (
                  <button
                    key={category}
                    type="button"
                    className={`note-category-chip note-tone-${getCategoryTone(category)} ${isPrimary ? "is-active" : ""}`}
                    aria-pressed={isPrimary}
                    onClick={() =>
                      updateDraft({
                        categories: [
                          category,
                          ...draft.categories.filter((item) => item !== category),
                        ],
                      })
                    }
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ParentNoteField
        noteType="PROGRAMMING"
        basePath="/programming"
        draft={draft}
        isEditing={isEditing}
        onChange={updateDraft}
      />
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
          isSaving={isSaving}
          onChange={updateDraft}
          onSave={handleSave}
          onDelete={handleDelete}
          onEdit={() => setIsEditing(true)}
          onCancel={handleCancelEdit}
          onBack={handleBack}
          backLabel="程式筆記"
          titleLabel="筆記標題"
          titlePlaceholder="輸入標題"
          contentPlaceholder="寫下重點、做法、範例程式碼，或踩過的坑…"
          proseLabel="程式筆記內容"
          meta={meta}
        />
      </div>

      {isLeaveConfirmOpen && (
        <LeaveConfirmDialog
          mode={confirmMode}
          isSaving={isSaving}
          onCancel={handleCancelLeaveConfirm}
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
