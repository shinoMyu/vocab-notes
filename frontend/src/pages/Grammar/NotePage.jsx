import { useParams } from "react-router-dom";

import NotePageStatus from "../../components/NotePageStatus";
import LeaveConfirmDialog from "../../components/NoteEditor/LeaveConfirmDialog";
import useNotePageState from "../../components/NoteEditor/useNotePageState";
import GrammarEditor from "./components/GrammarEditor";
import {
  createGrammarDraft,
  normalizeGrammarNote,
} from "./grammarData";

import "./shared.css";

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

function toGrammarNotePayload(draft) {
  return {
    noteType: "GRAMMAR",
    language: draft.language,
    title: draft.title.trim(),
    categories: draft.categories,
    parentId: draft.parentId ?? null,
    content: draft.content,
    relatedVocabularyIds: draft.relatedVocab.map((item) => item.id),
  };
}

function GrammarNotePage({ noteId }) {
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
    basePath: "/grammar",
    normalize: normalizeGrammarNote,
    createNewDraft: buildNewDraft,
    createDraftFromSaved: createGrammarDraft,
    toPayload: toGrammarNotePayload,
    titleRequiredMessage: "請先輸入文法標題，再儲存筆記。",
  });

  if (isLoading) {
    return <NotePageStatus status="loading" />;
  }

  if (loadError) {
    return (
      <NotePageStatus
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
        status="not-found"
        backTo="/grammar"
        backLabel="回到文法筆記"
      />
    );
  }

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

  return <GrammarNotePage key={noteId} noteId={noteId} />;
}

export default NoteRoute;
