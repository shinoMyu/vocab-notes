import { request } from "./client";

const TAGS_PATH = "/api/tags";
const VOCABULARY_PATH = "/api/vocabulary";

// 列出指定語言適用的自訂標籤
export function getTags(language) {
  return request(`${TAGS_PATH}?language=${encodeURIComponent(language)}`);
}

// 新增標籤（name 必填，color 可省略）
export function createTag(data) {
  return request(TAGS_PATH, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// 把標籤掛到單字上（已存在時後端會直接略過）
export function attachTag(entryId, tagId) {
  return request(
    `${VOCABULARY_PATH}/${encodeURIComponent(entryId)}/tags/${encodeURIComponent(tagId)}`,
    { method: "PUT" }
  );
}

// 把標籤從單字上移除
export function detachTag(entryId, tagId) {
  return request(
    `${VOCABULARY_PATH}/${encodeURIComponent(entryId)}/tags/${encodeURIComponent(tagId)}`,
    { method: "DELETE" }
  );
}

// 刪除整個標籤（所有單字上的關聯會一起消失）
export function deleteTag(tagId) {
  return request(`${TAGS_PATH}/${encodeURIComponent(tagId)}`, {
    method: "DELETE",
  });
}
