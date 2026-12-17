import { useEffect, useMemo, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { Link2 } from "lucide-react";

import { createNote, getNotes } from "../../api/notes";
import "./editor-link-control.css";

const NOTE_TYPES = [
  { type: "GRAMMAR", label: "文法", path: "/grammar" },
  { type: "PROGRAMMING", label: "程式", path: "/programming" },
];

function normalizeHref(value) {
  if (
    /^[a-z][a-z0-9+.-]*:/i.test(value) ||
    value.startsWith("/") ||
    value.startsWith("#")
  ) {
    return value;
  }

  return `https://${value}`;
}

function EditorLinkControl({ editor }) {
  const rootRef = useRef(null);
  const hasFetchedRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [href, setHref] = useState("");
  const [noteKeyword, setNoteKeyword] = useState("");
  const [noteState, setNoteState] = useState({ status: "idle", items: [] });
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const linkState = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? {
            isActive: current.isActive("link"),
            href: current.getAttributes("link").href ?? "",
          }
        : { isActive: false, href: "" },
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  // 站內筆記清單只在第一次開啟時載入，之後沿用
  useEffect(() => {
    if (!isOpen || hasFetchedRef.current) return;

    hasFetchedRef.current = true;
    setNoteState({ status: "loading", items: [] });

    Promise.all(NOTE_TYPES.map((item) => getNotes({ type: item.type })))
      .then((groups) => {
        const items = NOTE_TYPES.flatMap((item, index) =>
          (groups[index] ?? []).map((note) => ({
            key: `${item.type}-${note.id}`,
            title: note.title || "未命名筆記",
            label: item.label,
            href: `${item.path}/${note.id}`,
          }))
        );

        setNoteState({ status: "ready", items });
      })
      .catch(() => setNoteState({ status: "error", items: [] }));
  }, [isOpen]);

  const visibleNotes = useMemo(() => {
    const keyword = noteKeyword.trim().toLowerCase();

    if (!keyword) return noteState.items;

    return noteState.items.filter((note) =>
      note.title.toLowerCase().includes(keyword)
    );
  }, [noteKeyword, noteState.items]);

  if (!editor) return null;

  // 沒有選取文字又不在連結上時，套用連結沒有意義
  const canApply = linkState.isActive || !editor.state.selection.empty;

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setIsOpen(false);
    }
  }

  function toggleOpen() {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    setHref(linkState.isActive ? linkState.href : "");
    setNoteKeyword("");
    setIsOpen(true);
  }

  function applyLink(value) {
    const target = (value ?? href).trim();

    if (!target || !canApply) return;

    const chain = editor.chain().focus();

    if (linkState.isActive) {
      chain.extendMarkRange("link");
    }

    chain.setLink({ href: normalizeHref(target) }).run();
    setIsOpen(false);
  }

  function removeLink() {
    editor.chain().focus().unsetLink().run();
    setIsOpen(false);
  }

  // 搜不到要連的筆記時，直接建一篇同名筆記並連過去
  async function createAndLink(type) {
    const title = noteKeyword.trim();

    if (!title || !canApply || isCreating) return;

    setIsCreating(true);
    setCreateError("");

    try {
      const payload =
        type === "GRAMMAR"
          ? {
              noteType: "GRAMMAR",
              language: "en",
              title,
              categories: [],
              content: "",
              relatedVocabularyIds: [],
            }
          : {
              noteType: "PROGRAMMING",
              title,
              categories: [],
              content: "",
              relatedVocabularyIds: null,
            };

      const created = await createNote(payload);
      const path = type === "GRAMMAR" ? "/grammar" : "/programming";
      const hrefValue = `${path}/${created.id}`;

      setNoteState((previous) => ({
        status: "ready",
        items: [
          ...previous.items,
          {
            key: `${type}-${created.id}`,
            title,
            label: type === "GRAMMAR" ? "文法" : "程式",
            href: hrefValue,
          },
        ],
      }));

      setHref(hrefValue);
      applyLink(hrefValue);
    } catch (error) {
      setCreateError(error?.message || "新增筆記失敗");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div
      className="editor-link-control"
      ref={rootRef}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className={`note-toolbar-button ${linkState.isActive ? "is-active" : ""}`}
        title="連結"
        aria-label="連結"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={toggleOpen}
      >
        <Link2 size={17} strokeWidth={1.8} />
      </button>

      {isOpen && (
        <div className="editor-link-popover" role="dialog" aria-label="插入連結">
          <input
            className="editor-link-input"
            type="text"
            value={href}
            placeholder="網址，或站內路徑如 /grammar/12"
            aria-label="連結網址"
            autoFocus
            spellCheck={false}
            onChange={(event) => setHref(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
          />

          <div className="editor-link-actions">
            {linkState.isActive && (
              <button
                type="button"
                className="editor-link-remove"
                onClick={removeLink}
              >
                移除連結
              </button>
            )}

            <button
              type="button"
              className="editor-link-apply"
              disabled={!canApply || href.trim() === ""}
              onClick={() => applyLink()}
            >
              套用
            </button>
          </div>

          {!canApply && (
            <p className="editor-link-hint">先選取要加連結的文字</p>
          )}

          <div className="editor-link-picker">
            <span className="editor-link-picker-title">從筆記挑選</span>

            <input
              className="editor-link-search"
              type="text"
              value={noteKeyword}
              placeholder="搜尋筆記標題…"
              aria-label="搜尋筆記"
              spellCheck={false}
              onChange={(event) => setNoteKeyword(event.target.value)}
            />

            {noteState.status === "loading" ? (
              <p className="editor-link-hint">正在載入筆記…</p>
            ) : noteState.status === "error" ? (
              <p className="editor-link-hint">無法載入筆記清單</p>
            ) : visibleNotes.length === 0 ? (
              <p className="editor-link-hint">沒有符合的筆記</p>
            ) : (
              <ul className="editor-link-note-list">
                {visibleNotes.map((note) => (
                  <li key={note.key}>
                    <button
                      type="button"
                      className="editor-link-note"
                      disabled={!canApply}
                      onClick={() => {
                        setHref(note.href);
                        applyLink(note.href);
                      }}
                    >
                      <span className="editor-link-note-type">
                        {note.label}
                      </span>
                      <span className="editor-link-note-title">
                        {note.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {noteKeyword.trim() !== "" && (
              <div className="editor-link-create">
                <span className="editor-link-create-label">
                  沒有這篇？新建並連結：
                </span>

                <div className="editor-link-create-actions">
                  <button
                    type="button"
                    className="editor-link-create-button"
                    disabled={!canApply || isCreating}
                    onClick={() => createAndLink("GRAMMAR")}
                  >
                    {isCreating ? "建立中…" : "文法筆記"}
                  </button>
                  <button
                    type="button"
                    className="editor-link-create-button"
                    disabled={!canApply || isCreating}
                    onClick={() => createAndLink("PROGRAMMING")}
                  >
                    {isCreating ? "建立中…" : "程式筆記"}
                  </button>
                </div>

                {createError && (
                  <p className="editor-link-hint">{createError}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default EditorLinkControl;
