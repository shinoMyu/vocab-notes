import { request } from "./client";

const NOTES_PATH = "/api/notes";

export function getNotes({ type, language } = {}) {
  const params = new URLSearchParams();

  if (type) params.set("type", type);
  if (language) params.set("language", language);

  const query = params.toString();

  return request(query ? `${NOTES_PATH}?${query}` : NOTES_PATH);
}

export function getNote(id) {
  return request(`${NOTES_PATH}/${encodeURIComponent(id)}`);
}

export function createNote(data) {
  return request(NOTES_PATH, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateNote(id, data) {
  return request(`${NOTES_PATH}/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deleteNote(id) {
  return request(`${NOTES_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getNotesByVocabulary(vocabularyId) {
  return request(
    `${NOTES_PATH}/by-vocabulary/${encodeURIComponent(vocabularyId)}`
  );
}
