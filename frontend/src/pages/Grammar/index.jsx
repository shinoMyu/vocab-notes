import LoadErrorState from "../../components/LoadErrorState";
import useNotesList from "../../hooks/useNotesList";
import GrammarList from "./components/GrammarList";
import { normalizeGrammarNote } from "./grammarData";

import "./shared.css";
import "./index.css";

function Grammar() {
  const { notes, isLoading, loadError, handleReload } = useNotesList(
    "GRAMMAR",
    normalizeGrammarNote
  );

  return (
    <div className="grammar-index">
      <header className="grammar-page-heading">
        <div className="grammar-heading-info">
          <p className="grammar-eyebrow">GRAMMAR NOTES</p>

          <h1>文法筆記</h1>
        </div>
      </header>

      {isLoading ? (
        <div className="grammar-state">
          <span className="grammar-eyebrow">LOADING</span>

          <p>正在載入文法筆記…</p>
        </div>
      ) : loadError ? (
        <LoadErrorState
          title="無法載入文法筆記"
          message={loadError}
          onRetry={handleReload}
        />
      ) : (
        <GrammarList notes={notes} />
      )}
    </div>
  );
}

export default Grammar;
