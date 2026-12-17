import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import { getNotes } from "../../api/notes";
import SearchBar from "../../components/SearchBar";
import NoteIndexList from "../../components/NoteIndexList";
import SortMenu from "../../components/SortMenu";
import {
  PROGRAMMING_CATEGORIES,
  getCategoryTone,
  normalizeProgrammingNote,
} from "./noteData";
import {
  NOTE_SORT_DIRECTION_LABELS,
  NOTE_SORT_OPTIONS,
  sortNotes,
  toPlainText,
} from "../../utils/noteUtils";

// 每篇只歸在主分類（categories[0]）底下，其餘分類顯示在列上
function buildGroups(notes) {
  const groups = PROGRAMMING_CATEGORIES.filter((category) =>
    notes.some((note) => note.categories[0] === category)
  ).map((category) => ({
    key: category,
    label: category,
    tone: getCategoryTone(category),
    notes: notes.filter((note) => note.categories[0] === category),
    createState: { category },
  }));

  const uncategorized = notes.filter((note) => note.categories.length === 0);

  if (uncategorized.length > 0) {
    groups.push({
      key: "uncategorized",
      label: "未分類",
      tone: "slate",
      notes: uncategorized,
      createState: {},
    });
  }

  return groups;
}

function Programming() {
  const [notes, setNotes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [sortKey, setSortKey] = useState("updated");
  const [sortDirection, setSortDirection] = useState("desc");

  function handleSortKeyChange(nextKey) {
    setSortKey(nextKey);
    setSortDirection(nextKey === "title" ? "asc" : "desc");
  }

  useEffect(() => {
    let cancelled = false;

    getNotes({ type: "PROGRAMMING" })
      .then((data) => {
        if (cancelled) return;

        setNotes(
          data
            .map(normalizeProgrammingNote)
            .filter((note) => note.parentId == null)
        );
        setLoadError("");
      })
      .catch((requestError) => {
        if (cancelled) return;

        setNotes([]);
        setLoadError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  function handleReload() {
    setIsLoading(true);
    setLoadError("");
    setReloadToken((token) => token + 1);
  }

  const normalizedKeyword = keyword.trim().toLowerCase();

  const filteredNotes = useMemo(
    () =>
      sortNotes(notes, sortKey, sortDirection).filter((note) => {
        if (!normalizedKeyword) return true;

        const searchableText = [
          note.title,
          ...note.categories,
          toPlainText(note.content),
        ]
          .join(" ")
          .toLowerCase();

        return searchableText.includes(normalizedKeyword);
      }),
    [notes, normalizedKeyword, sortKey, sortDirection]
  );

  const groups = useMemo(() => buildGroups(filteredNotes), [filteredNotes]);

  return (
    <div className="note-index">
      <header className="note-index-heading">
        <div className="note-index-heading-info">
          <p className="note-index-eyebrow">PROGRAMMING NOTES</p>

          <h1>程式與技術筆記</h1>

          {!isLoading && !loadError && notes.length > 0 && (
            <span className="note-index-count">共 {notes.length} 篇筆記</span>
          )}
        </div>

        <Link to="/programming/new" className="note-button-primary">
          <Plus size={16} strokeWidth={2} />
          新增筆記
        </Link>
      </header>

      <div className="note-index-toolbar">
        <div className="note-index-search">
          <SearchBar
            value={keyword}
            onChange={setKeyword}
            placeholder="搜尋標題、分類或內容…"
            ariaLabel="搜尋程式筆記"
            onSubmit={(value) => setKeyword(value)}
          />
        </div>

        {notes.length > 0 && (
          <SortMenu
            value={sortKey}
            options={NOTE_SORT_OPTIONS}
            onChange={handleSortKeyChange}
            direction={sortDirection}
            directionLabels={NOTE_SORT_DIRECTION_LABELS}
            onDirectionChange={setSortDirection}
          />
        )}
      </div>

      {isLoading ? (
        <div className="note-index-empty">
          <p>正在載入程式筆記…</p>
        </div>
      ) : loadError ? (
        <div className="note-index-empty" role="alert">
          <p>無法載入程式筆記：{loadError}</p>

          <button type="button" onClick={handleReload}>
            重新載入
          </button>
        </div>
      ) : notes.length === 0 ? (
        <div className="note-index-empty">
          <p>還沒有任何筆記。先把一個技術主題記下來吧。</p>

          <Link to="/programming/new" className="note-button-primary">
            新增第一篇筆記
          </Link>
        </div>
      ) : groups.length === 0 ? (
        <div className="note-index-empty">
          <p>沒有符合的筆記，試試其他關鍵字。</p>

          <button type="button" onClick={() => setKeyword("")}>
            清除搜尋
          </button>
        </div>
      ) : (
        <NoteIndexList
          groups={groups}
          basePath="/programming"
          createPath="/programming/new"
          expandAll={Boolean(normalizedKeyword)}
        />
      )}
    </div>
  );
}

export default Programming;
