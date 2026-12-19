const STORAGE_KEY = "vocabnotes.recentNotes";
const MAX_RECENT_NOTES = 5;

function isValidRecentNote(note) {
  return (
    note &&
    typeof note === "object" &&
    typeof note.path === "string" &&
    note.path.startsWith("/") &&
    typeof note.title === "string"
  );
}

export function getRecentNotes() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");

    if (!Array.isArray(stored)) return [];

    return stored.filter(isValidRecentNote).slice(0, MAX_RECENT_NOTES);
  } catch {
    return [];
  }
}

export function addRecentNote({ id, noteType, title, path, category }) {
  if (!path) return;

  const entry = {
    id,
    noteType,
    title: title || "未命名筆記",
    path,
    category: category || "",
    viewedAt: Date.now(),
  };

  const next = [
    entry,
    ...getRecentNotes().filter((note) => note.path !== path),
  ].slice(0, MAX_RECENT_NOTES);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 無法寫入 localStorage 時略過，不影響筆記瀏覽
  }
}

export function removeRecentNote(path) {
  const next = getRecentNotes().filter((note) => note.path !== path);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 同上
  }
}
