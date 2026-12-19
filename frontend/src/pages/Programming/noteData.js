import { createNoteDraft, normalizeNoteBase } from "../../utils/noteUtils";

export { getCategoryTone } from "../../utils/noteTones";

// 需與後端 src/main/java/com/vocabnotes/constant/NoteCategories.java 的 PROGRAMMING 同步
export const PROGRAMMING_CATEGORIES = [
  "程式語言",
  "資料結構",
  "演算法",
  "前端",
  "後端",
  "資料庫",
  "工具",
  "架構",
];

export function normalizeProgrammingNote(note) {
  return normalizeNoteBase(note);
}

// relatedVocabularyIds 傳 null 表示不更動既有的單字關聯
export function toProgrammingNotePayload(draft) {
  return {
    noteType: "PROGRAMMING",
    title: draft.title.trim(),
    categories: draft.categories,
    parentId: draft.parentId ?? null,
    content: draft.content ?? "",
    relatedVocabularyIds: null,
  };
}

export function createProgrammingDraft(note) {
  return createNoteDraft(note);
}

export function createProgrammingDraftFromState(state) {
  const draft = createProgrammingDraft(null);

  if (state?.category) {
    draft.categories = [state.category];
  }

  return draft;
}
