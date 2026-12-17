import { useEffect, useState } from "react";

import { getNotes } from "../../api/notes";
import GrammarList from "./components/GrammarList";
import { normalizeGrammarNote } from "./grammarData";

import "./shared.css";
import "./index.css";

function Grammar() {
  const [notes, setNotes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: "GRAMMAR" })
      .then((data) => {
        if (cancelled) return;

        const normalized = data
          .map(normalizeGrammarNote)
          .filter((note) => note.parentId == null);

        setNotes(normalized);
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
  }, [reloadToken]);

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((token) => token + 1);
  }

  return (
    <div className="grammar-index">
      <header className="grammar-page-heading">
        <div className="grammar-heading-info">
          <p className="grammar-eyebrow">GRAMMAR NOTES</p>

          <h1>文法筆記</h1>

          {!isLoading && !loadError && notes.length > 0 && (
            <span className="grammar-count">共 {notes.length} 篇筆記</span>
          )}
        </div>
      </header>

      {isLoading ? (
        <div className="grammar-state">
          <span className="grammar-eyebrow">LOADING</span>

          <p>正在載入文法筆記…</p>
        </div>
      ) : loadError ? (
        <div className="grammar-state" role="alert">
          <span className="grammar-eyebrow">CONNECTION ERROR</span>

          <h2>無法載入文法筆記</h2>

          <p>{loadError}</p>

          <button
            type="button"
            className="note-button-secondary"
            onClick={handleReload}
          >
            重新載入
          </button>
        </div>
      ) : (
        <GrammarList notes={notes} />
      )}
    </div>
  );
}

export default Grammar;
