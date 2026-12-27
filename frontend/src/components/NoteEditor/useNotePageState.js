import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useLocation, useNavigate } from "react-router-dom";

import { createNote, deleteNote, getNote, updateNote } from "../../api/notes";
import { isNumericNoteId } from "../../utils/noteUtils";
import {
  addRecentNote,
  removeRecentNote,
} from "../../utils/recentNotes";

function recordRecentNote(note, rawNoteType, basePath) {
  if (!note?.id) return;

  addRecentNote({
    id: note.id,
    noteType:
      rawNoteType === "GRAMMAR" || rawNoteType === "PROGRAMMING"
        ? rawNoteType
        : basePath === "/grammar"
          ? "GRAMMAR"
          : "PROGRAMMING",
    title: note.title,
    path: `${basePath}/${note.id}`,
    category: note.categories?.[0] ?? "",
  });
}

// 文法 / 程式筆記共用的頁面狀態機：載入、草稿、儲存、編輯切換、離開確認、刪除
export default function useNotePageState({
  noteId,
  basePath,
  normalize,
  createNewDraft,
  createDraftFromSaved,
  toPayload,
  titleRequiredMessage,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const isNew = noteId === "new";
  // 舊版網址使用字串 id，直接視為找不到，不送出必定失敗的請求
  const isInvalidId = !isNew && !isNumericNoteId(noteId);

  const [savedNote, setSavedNote] = useState(null);
  // blocker 在導航當下才呼叫，用 ref 才不會拿到尚未重新渲染的舊狀態
  const dirtyRef = useRef(false);
  const [draft, setDraft] = useState(() =>
    isNew ? createNewDraft(location.state) : null
  );
  const [baseline, setBaseline] = useState(() =>
    isNew
      ? JSON.stringify(toPayload(createNewDraft(location.state)))
      : null
  );
  const [isLoading, setIsLoading] = useState(!isNew && !isInvalidId);
  const [loadError, setLoadError] = useState("");
  const [isNotFound, setIsNotFound] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [isEditing, setIsEditing] = useState(isNew);
  const [editorKey, setEditorKey] = useState(0);
  const [isDiscardEditOpen, setIsDiscardEditOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState("leave");

  const draftPayload = useMemo(
    () => (draft ? JSON.stringify(toPayload(draft)) : null),
    [draft, toPayload]
  );
  const isDirty = draftPayload !== null && draftPayload !== baseline;

  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [isDirty]);

  const shouldBlockNavigation = useCallback(() => dirtyRef.current, []);
  const blocker = useBlocker(shouldBlockNavigation);
  const isRouteBlocked = blocker.state === "blocked";

  useEffect(() => {
    if (!isDirty) return undefined;

    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (isNew || isInvalidId) return undefined;

    let cancelled = false;

    getNote(noteId)
      .then((data) => {
        if (cancelled) return;

        const note = normalize(data);
        const loadedDraft = createDraftFromSaved(note);

        setSavedNote(note);
        setDraft(loadedDraft);
        setBaseline(JSON.stringify(toPayload(loadedDraft)));
        setLoadError("");
        setIsNotFound(false);
        recordRecentNote(note, data?.noteType, basePath);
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
  }, [basePath, isInvalidId, isNew, noteId, reloadToken, normalize, createDraftFromSaved, toPayload]);

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setIsNotFound(false);
    setReloadToken((token) => token + 1);
  }

  function updateDraft(patch) {
    setDraft((previous) => (previous ? { ...previous, ...patch } : previous));
    setError("");
  }

  function markClean() {
    dirtyRef.current = false;
  }

  async function commitDraft() {
    if (!draft) return null;

    if (!draft.title.trim()) {
      setError(titleRequiredMessage);
      return null;
    }

    try {
      const payload = toPayload(draft);
      const response = isNew
        ? await createNote(payload)
        : await updateNote(draft.id, payload);
      const saved = normalize(response);
      const savedDraft = createDraftFromSaved(saved);

      setSavedNote(saved);
      setDraft(savedDraft);
      setBaseline(JSON.stringify(toPayload(savedDraft)));
      markClean();
      setError("");
      recordRecentNote(saved, response?.noteType, basePath);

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
        navigate(`${basePath}/${saved.id}`, { replace: true });
      } else {
        setIsEditing(false);
      }

      return true;
    } finally {
      setIsSaving(false);
    }
  }

  function exitEditMode() {
    const restored = savedNote ? createDraftFromSaved(savedNote) : draft;

    if (savedNote) {
      setDraft(restored);
    }

    if (restored) {
      setBaseline(JSON.stringify(toPayload(restored)));
    }

    markClean();
    setIsEditing(false);
    setIsDiscardEditOpen(false);
    setConfirmMode("leave");
    setEditorKey((previous) => previous + 1);
  }

  function handleCancelEdit() {
    if (isDirty) {
      setConfirmMode("discard-edit");
      setIsDiscardEditOpen(true);
      return;
    }

    exitEditMode();
  }

  function handleBack() {
    // 有未儲存變更時由 router blocker 攔截並開啟離開確認
    navigate(basePath);
  }

  function handleCancelLeaveConfirm() {
    if (isRouteBlocked) {
      blocker.reset();
    }

    setIsDiscardEditOpen(false);
    setConfirmMode("leave");
  }

  async function handleSaveAndLeave() {
    if (isSaving) return;

    const shouldProceed = isRouteBlocked;

    setIsSaving(true);

    try {
      const saved = await commitDraft();

      if (!saved) {
        if (shouldProceed) blocker.reset();
        setIsDiscardEditOpen(false);
        return;
      }

      setIsDiscardEditOpen(false);

      if (shouldProceed) {
        blocker.proceed();
      } else {
        navigate(basePath);
      }
    } finally {
      setIsSaving(false);
    }
  }

  function handleDiscardAndLeave() {
    markClean();
    setIsDiscardEditOpen(false);

    if (isRouteBlocked) {
      blocker.proceed();
    } else {
      navigate(basePath);
    }
  }

  function handleDiscardEdit() {
    exitEditMode();
  }

  async function handleDelete() {
    if (!draft?.id || isSaving) return;

    setIsSaving(true);

    try {
      await deleteNote(draft.id);
      removeRecentNote(`${basePath}/${draft.id}`);
      markClean();
      navigate(basePath, { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  const isLeaveConfirmOpen = isDiscardEditOpen || isRouteBlocked;

  return {
    isNew,
    savedNote,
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
    confirmMode: isRouteBlocked ? "leave" : confirmMode,
    handleCancelLeaveConfirm,
    handleSave,
    handleCancelEdit,
    handleBack,
    handleSaveAndLeave,
    handleDiscardAndLeave,
    handleDiscardEdit,
    handleDelete,
  };
}
