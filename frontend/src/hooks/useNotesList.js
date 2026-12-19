import { useCallback, useEffect, useState } from "react";

import { getNotes } from "../api/notes";

// 載入某一類型的頂層筆記，供文法與程式筆記首頁共用
export default function useNotesList(noteType, normalize) {
  const [notes, setNotes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: noteType })
      .then((data) => {
        if (cancelled) return;

        setNotes(data.map(normalize).filter((note) => note.parentId == null));
        setLoadError("");
      })
      .catch((requestError) => {
        if (cancelled) return;

        setNotes([]);
        setLoadError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [noteType, normalize, reloadToken]);

  const handleReload = useCallback(() => {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((token) => token + 1);
  }, []);

  return { notes, isLoading, loadError, handleReload };
}
