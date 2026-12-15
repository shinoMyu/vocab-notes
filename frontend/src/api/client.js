const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

export async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("尚未設定 VITE_API_BASE_URL，請參考 frontend/.env.example。");
  }

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new Error("無法連線到伺服器，請確認後端服務是否已啟動。");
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
