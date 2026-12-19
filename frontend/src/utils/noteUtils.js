export const NOTE_SORT_OPTIONS = [
  { value: "updated", label: "更新時間" },
  { value: "created", label: "建立時間" },
  { value: "title", label: "標題" },
];

export const NOTE_GROUP_PREVIEW_COUNT = 2;

// 每組先挑查看次數最多的前兩篇，其餘維持原本排序
export function orderGroupNotes(notes) {
  if (notes.length <= NOTE_GROUP_PREVIEW_COUNT) return notes;

  const pinned = notes
    .map((note, index) => ({ note, index }))
    .sort((a, b) => {
      const viewDiff = (b.note.viewCount ?? 0) - (a.note.viewCount ?? 0);

      return viewDiff !== 0 ? viewDiff : a.index - b.index;
    })
    .slice(0, NOTE_GROUP_PREVIEW_COUNT)
    .map((item) => item.note);

  const pinnedIds = new Set(pinned.map((note) => note.id));

  return [...pinned, ...notes.filter((note) => !pinnedIds.has(note.id))];
}

// 分組預覽：預設只顯示排序後的前幾篇，其餘收在「還有 N 篇」裡
export function getGroupPreview(notes, isShowingAll) {
  const orderedNotes = orderGroupNotes(notes);

  return {
    visibleNotes: isShowingAll
      ? orderedNotes
      : orderedNotes.slice(0, NOTE_GROUP_PREVIEW_COUNT),
    hiddenCount: orderedNotes.length - NOTE_GROUP_PREVIEW_COUNT,
  };
}

export const NOTE_SORT_DIRECTION_LABELS = {
  updated: { desc: "新→舊", asc: "舊→新" },
  created: { desc: "新→舊", asc: "舊→新" },
  title: { asc: "A→Z", desc: "Z→A" },
};

function parseTime(value) {
  if (!value) return NaN;

  return Date.parse(value);
}

// 排序鍵只算一次；缺時間的項目一律排最後，同值時以更新時間、id 決定順序
export function sortNotes(notes, sortKey = "updated", direction = "desc") {
  const sign = direction === "asc" ? 1 : -1;

  const items = notes.map((note) => ({
    note,
    title: note.title ?? "",
    updated: parseTime(note.updatedAt),
    created: parseTime(note.createdAt),
    id: Number(note.id) || 0,
  }));

  return items
    .sort((a, b) => {
      let primary = 0;

      if (sortKey === "title") {
        primary =
          a.title.localeCompare(b.title, "zh-Hant", {
            sensitivity: "base",
            numeric: true,
          }) * sign;
      } else {
        const aTime = sortKey === "created" ? a.created : a.updated;
        const bTime = sortKey === "created" ? b.created : b.updated;
        const aMissing = Number.isNaN(aTime);
        const bMissing = Number.isNaN(bTime);

        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        if (!aMissing) primary = (aTime - bTime) * sign;
      }

      if (primary !== 0) return primary;

      const aUpdated = Number.isNaN(a.updated) ? 0 : a.updated;
      const bUpdated = Number.isNaN(b.updated) ? 0 : b.updated;

      if (aUpdated !== bUpdated) return bUpdated - aUpdated;

      return b.id - a.id;
    })
    .map((item) => item.note);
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

  const parsed = new DOMParser().parseFromString(
    html.replace(/<[^>]+>/g, " "),
    "text/html"
  );

  return (parsed.body.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function isNumericNoteId(value) {
  return /^\d+$/.test(value);
}

export function normalizeNoteBase(note) {
  return {
    id: note.id,
    title: note.title ?? "",
    categories: note.categories ?? [],
    parentId: note.parentId ?? null,
    content: note.content ?? "",
    viewCount: note.viewCount ?? 0,
    createdAt: note.createdAt ?? null,
    updatedAt: note.updatedAt ?? null,
  };
}

export function createNoteDraft(note) {
  return {
    id: note?.id ?? null,
    title: note?.title ?? "",
    categories: [...(note?.categories ?? [])],
    parentId: note?.parentId ?? null,
    content: note?.content ?? "",
    updatedAt: note?.updatedAt ?? null,
  };
}
