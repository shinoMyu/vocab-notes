import "./load-error-state.css";

function LoadErrorState({
  title,
  message,
  onRetry,
  action,
  titleAs: Title = "h2",
}) {
  return (
    <div className="load-error-state" role="alert">
      <div className="load-error-state-content">
        <span className="load-error-state-eyebrow">CONNECTION ERROR</span>

        <Title>{title}</Title>

        <p>{message}</p>

        {(onRetry || action) && (
          <div className="load-error-state-actions">
            {onRetry && (
              <button
                type="button"
                className="note-button-secondary"
                onClick={onRetry}
              >
                重新載入
              </button>
            )}

            {action}
          </div>
        )}
      </div>
    </div>
  );
}

export default LoadErrorState;
