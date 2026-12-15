import { Link } from "react-router-dom";

const VARIANTS = {
  grammar: {
    page: "grammar-note-page",
    box: "grammar-note-missing",
    eyebrow: "grammar-eyebrow",
    primary: "grammar-button-primary",
    secondary: "grammar-button-secondary",
    actions: "grammar-note-missing-actions",
  },
  note: {
    page: "note-page",
    box: "note-missing",
    eyebrow: "note-eyebrow",
    primary: "note-button-primary",
    secondary: "note-button-secondary",
    actions: "note-missing-actions",
  },
};

function NotePageStatus({
  variant = "note",
  status,
  errorMessage,
  backTo,
  backLabel,
  onReload,
}) {
  const classes = VARIANTS[variant] ?? VARIANTS.note;

  if (status === "loading") {
    return (
      <div className={classes.page}>
        <div className={classes.box}>
          <span className={classes.eyebrow}>LOADING</span>

          <h1>正在載入筆記</h1>

          <p>請稍候片刻。</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={classes.page}>
        <div className={classes.box} role="alert">
          <span className={classes.eyebrow}>CONNECTION ERROR</span>

          <h1>無法載入這篇筆記</h1>

          <p>{errorMessage}</p>

          <div className={classes.actions}>
            <button
              type="button"
              className={classes.primary}
              onClick={onReload}
            >
              重新載入
            </button>

            <Link to={backTo} className={classes.secondary}>
              {backLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={classes.page}>
      <div className={classes.box}>
        <span className={classes.eyebrow}>NOTE NOT FOUND</span>

        <h1>找不到這篇筆記</h1>

        <p>它可能已經被刪除，或這個連結有誤。</p>

        <div className={classes.actions}>
          <Link to={backTo} className={classes.secondary}>
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default NotePageStatus;
