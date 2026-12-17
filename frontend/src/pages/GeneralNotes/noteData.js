export const GENERAL_NOTE_DEFAULT_TITLE = "未命名筆記";

export function normalizeGeneralNote(note) {
  const title = note.title ?? "";

  // 後端會把空白標題存成預設值，讀回時還原成空字串，
  // 讓畫面與編輯狀態一致（輸入框改以預設標題當 placeholder）
  return {
    id: note.id,
    title: title === GENERAL_NOTE_DEFAULT_TITLE ? "" : title,
    content: note.content ?? "",
    parentId: note.parentId ?? null,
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
    parentId: note.parentId ?? null,
    relatedVocabularyIds: null,
  };
}
