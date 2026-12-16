const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const DEFAULT_TIMEOUT = 15000;

export async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("尚未設定 VITE_API_BASE_URL，請參考 frontend/.env.example。");
  }

  const {
    signal: callerSignal,
    timeout = DEFAULT_TIMEOUT,
    headers: optionHeaders,
    ...fetchOptions
  } = options;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);

  function handleCallerAbort() {
    controller.abort(callerSignal?.reason);
  }

  if (callerSignal) {
    if (callerSignal.aborted) {
      handleCallerAbort();
    } else {
      callerSignal.addEventListener("abort", handleCallerAbort, { once: true });
    }
  }

  const headers = {
    ...(fetchOptions.body != null && { "Content-Type": "application/json" }),
    ...optionHeaders,
  };

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (error) {
    if (callerSignal?.aborted) {
      throw error;
    }

    if (timedOut) {
      throw new Error("伺服器回應逾時，請稍後再試。", { cause: error });
    }

    throw new Error("無法連線到伺服器，請確認後端服務是否已啟動。", {
      cause: error,
    });
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", handleCallerAbort);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(
      body?.message || `API 請求失敗：HTTP ${response.status}`
    );

    error.status = response.status;

    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}
