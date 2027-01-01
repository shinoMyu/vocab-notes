import { Link } from "react-router-dom";

import LoadErrorState from "../LoadErrorState";

function NotePageStatus({
  status,
  errorMessage,
  backTo,
  backLabel,
  onReload,
}) {
  if (status === "loading") {
    return (
      <div className="note-page">
        <div className="note-missing">
          <span className="note-eyebrow">LOADING</span>

          <h1>正在載入筆記</h1>

          <p>請稍候片刻。</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="note-page">
        <LoadErrorState
          titleAs="h1"
          title="無法載入這篇筆記"
          message={errorMessage}
          onRetry={onReload}
          action={
            <Link to={backTo} className="note-button-secondary">
              {backLabel}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="note-page">
      <div className="note-missing">
        <span className="note-eyebrow">NOTE NOT FOUND</span>

        <h1>找不到這篇筆記</h1>

        <p>它可能已經被刪除，或這個連結有誤。</p>

        <div className="note-missing-actions">
          <Link to={backTo} className="note-button-secondary">
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default NotePageStatus;
