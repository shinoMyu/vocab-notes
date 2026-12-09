import { request } from "./client";

const VOCABULARY_PATH = "/api/vocabulary";

// 依語言查詢單字（en / ja）
export function getVocabulary(language) {
  return request(
    `${VOCABULARY_PATH}?language=${encodeURIComponent(language)}`
  );
}

export function createVocabulary(data) {
  return request(VOCABULARY_PATH, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateVocabulary(id, data) {
  return request(`${VOCABULARY_PATH}/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// 批次匯入單字（重複的由後端跳過）
export function importVocabulary(entries) {
  return request(`${VOCABULARY_PATH}/batch`, {
    method: "POST",
    body: JSON.stringify(entries),
  });
}

export function deleteVocabulary(id) {
  return request(`${VOCABULARY_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
