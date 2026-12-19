import { createNoteDraft, normalizeNoteBase } from "../../utils/noteUtils";

export { getCategoryTone } from "../../utils/noteTones";

// 需與後端 src/main/java/com/vocabnotes/constant/NoteCategories.java 的 GRAMMAR 同步
// languages 決定該分類出現在哪種語言的編輯器裡
export const GRAMMAR_CATEGORIES = [
  { name: "時態", languages: ["en", "ja"] },
  { name: "語態", languages: ["en", "ja"] },
  { name: "詞類", languages: ["en", "ja"] },
  { name: "助詞", languages: ["ja"] },
  { name: "句型", languages: ["en", "ja"] },
  { name: "接續", languages: ["en", "ja"] },
  { name: "語氣與情態", languages: ["en", "ja"] },
  { name: "敬語", languages: ["ja"] },
  { name: "活用", languages: ["ja"] },
  { name: "子句與修飾", languages: ["en", "ja"] },
  { name: "其他", languages: ["en", "ja"] },
];

export function getCategoriesForLanguage(language) {
  return GRAMMAR_CATEGORIES
    .filter((category) => category.languages.includes(language))
    .map((category) => category.name);
}

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "英文", short: "EN" },
  { value: "ja", label: "日文", short: "JA" },
];

export const LANGUAGE_LABELS = {
  en: "英文",
  ja: "日文",
};

// 舊版分類名稱對應，讓既有的筆記不會變成孤立分類
const LEGACY_CATEGORY_NAMES = {
  時態與體: "時態",
  語氣: "語氣與情態",
  敬語與禮貌表達: "敬語",
  比較: "其他",
  否定與疑問: "句型",
};

function normalizeCategories(categories) {
  return (categories ?? []).map(
    (category) => LEGACY_CATEGORY_NAMES[category] ?? category
  );
}

export function normalizeGrammarNote(note) {
  return {
    ...normalizeNoteBase(note),
    language: note.language ?? "en",
    categories: normalizeCategories(note.categories),
    relatedVocab: (note.relatedVocabulary ?? []).map((item) => ({
      id: item.id,
      term: item.term,
      language: item.language,
    })),
  };
}

export function createGrammarDraft(note) {
  return {
    ...createNoteDraft(note),
    language: note?.language ?? "en",
    relatedVocab: (note?.relatedVocab ?? []).map((item) => ({ ...item })),
  };
}
