export function sortByUpdatedAt(notes) {
  return [...notes].sort(
    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
  );
}

export function formatUpdatedAt(value) {
  if (!value) return "尚未儲存";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("zh-TW", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function toPlainText(html) {
  if (!html) return "";

  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isNumericNoteId(value) {
  return /^\d+$/.test(value);
}

export function normalizeNoteBase(note) {
  return {
    id: note.id,
    title: note.title ?? "",
    categories: note.categories ?? [],
    content: note.content ?? "",
    createdAt: note.createdAt ?? null,
    updatedAt: note.updatedAt ?? null,
  };
}

export function createNoteDraft(note) {
  return {
    id: note?.id ?? null,
    title: note?.title ?? "",
    categories: [...(note?.categories ?? [])],
    content: note?.content ?? "",
    updatedAt: note?.updatedAt ?? null,
  };
}
