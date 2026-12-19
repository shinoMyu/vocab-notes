import NotePageStatus from "../NotePageStatus";
import LeaveConfirmDialog from "./LeaveConfirmDialog";
import useNotePageState from "./useNotePageState";

// 文法與程式筆記頁共用：載入狀態、錯誤提示與離開確認
function NotePageShell({ config, backTo, backLabel, children }) {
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
  } = useNotePageState(config);

  if (isLoading) {
    return <NotePageStatus status="loading" />;
  }

  if (loadError) {
    return (
      <NotePageStatus
        status="error"
        errorMessage={loadError}
        backTo={backTo}
        backLabel={backLabel}
        onReload={handleReload}
      />
    );
  }

  if (isNotFound || !draft) {
    return (
      <NotePageStatus
        status="not-found"
        backTo={backTo}
        backLabel={backLabel}
      />
    );
  }

  const editorProps = {
    draft,
    mode: isNew ? "create" : "note",
    isEditing,
    isDirty,
    isSaving,
    onChange: updateDraft,
    onSave: handleSave,
    onDelete: handleDelete,
    onEdit: () => setIsEditing(true),
    onCancel: handleCancelEdit,
    onBack: handleBack,
  };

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
        {children({ editorKey, isEditing, editorProps })}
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

export default NotePageShell;
