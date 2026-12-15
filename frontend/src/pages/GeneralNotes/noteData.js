export const GENERAL_NOTE_DEFAULT_TITLE = "未命名筆記";

export function normalizeGeneralNote(note) {
  return {
    id: note.id,
    title: note.title ?? "",
    content: note.content ?? "",
    createdAt: note.createdAt ?? null,
    updatedAt: note.updatedAt ?? null,
  };
}

// 一般筆記的卡片允許標題與內容皆為空，送出時補上預設標題與空內容
export function toGeneralNotePayload(note) {
  return {
    noteType: "GENERAL",
    title: note.title.trim() || GENERAL_NOTE_DEFAULT_TITLE,
    content: note.content ?? "",
    categories: [],
    relatedVocabularyIds: null,
  };
}
