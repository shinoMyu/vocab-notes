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

export function deleteVocabulary(id) {
  return request(`${VOCABULARY_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// 查詢詞條的關聯推薦（已確認與待確認）
export function getRecommendations(id) {
  return request(
    `${VOCABULARY_PATH}/${encodeURIComponent(id)}/recommendations`
  );
}

// 重新計算並產生關聯推薦
export function generateRecommendations(id) {
  return request(
    `${VOCABULARY_PATH}/${encodeURIComponent(id)}/recommendations`,
    { method: "POST" }
  );
}

// 確認某筆推薦關聯
export function confirmRecommendation(relationId) {
  return request(
    `/api/relations/${encodeURIComponent(relationId)}/confirm`,
    { method: "PATCH" }
  );
}

// 忽略某筆推薦關聯
export function ignoreRecommendation(relationId) {
  return request(`/api/relations/${encodeURIComponent(relationId)}/ignore`, {
    method: "PATCH",
  });
}
