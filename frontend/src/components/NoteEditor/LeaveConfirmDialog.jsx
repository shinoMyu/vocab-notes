import { useEffect, useRef } from "react";

function LeaveConfirmDialog({
  mode = "leave",
  isSaving = false,
  onCancel,
  onDiscard,
  onSaveAndLeave,
  onDiscardEdit,
}) {
  const isDiscardEdit = mode === "discard-edit";
  const dialogRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  const isSavingRef = useRef(isSaving);

  useEffect(() => {
    onCancelRef.current = onCancel;
    isSavingRef.current = isSaving;
  });

  useEffect(() => {
    const previousFocus = document.activeElement;

    dialogRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !isSavingRef.current) {
        onCancelRef.current();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);

      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus();
      }
    };
  }, []);

  return (
    <div
      className="note-modal-overlay"
      onClick={isSaving ? undefined : onCancel}
    >
      <div
        ref={dialogRef}
        className="note-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-leave-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="note-leave-title">
          {isDiscardEdit ? "放棄未儲存的變更？" : "尚有未儲存的變更"}
        </h3>

        <p>
          {isDiscardEdit
            ? "目前的修改不會被儲存。"
            : "要先儲存目前的內容，還是直接離開？"}
        </p>

        <div className="note-modal-actions">
          <button
            type="button"
            className="note-button-secondary"
            disabled={isSaving}
            onClick={onCancel}
          >
            {isDiscardEdit ? "繼續編輯" : "取消"}
          </button>

          {isDiscardEdit ? (
            <button
              type="button"
              className="note-button-secondary"
              onClick={onDiscardEdit}
            >
              捨棄變更
            </button>
          ) : (
            <>
              <button
                type="button"
                className="note-button-secondary"
                disabled={isSaving}
                onClick={onDiscard}
              >
                捨棄並離開
              </button>

              <button
                type="button"
                className="note-button-primary"
                disabled={isSaving}
                onClick={onSaveAndLeave}
              >
                {isSaving ? "儲存中…" : "儲存並離開"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default LeaveConfirmDialog;
