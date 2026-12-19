import { request } from "./client";

export function searchVocabulary({ q, language, limit, mode, source } = {}) {
  const params = new URLSearchParams();

  if (q) params.set("q", q);
  if (language) params.set("language", language);
  if (limit) params.set("limit", String(limit));
  if (mode) params.set("mode", mode);
  if (source) params.set("source", source);

  return request(`/api/search?${params.toString()}`);
}
