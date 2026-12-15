import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Color } from "@tiptap/extension-color";
import Placeholder from "@tiptap/extension-placeholder";
import { TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowLeft,
  Check,
  Link2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { getVocabulary } from "../../../api/vocabulary";
import EditorToolbar from "../../../components/NoteEditor/EditorToolbar";
import { formatUpdatedAt } from "../../../utils/noteUtils";
import {
  LANGUAGE_LABELS,
  getCategoriesForLanguage,
  getCategoryTone,
} from "../grammarData";

import "./GrammarEditor.css";

function sameVocab(a, b) {
  return a.id === b.id;
}

function shortMeaning(entry) {
  const line = (entry.chineseExplanation ?? "")
    .split("\n")
    .map((part) => part.trim())
    .find(Boolean);

  return line ?? "";
}

function GrammarEditor({
  draft,
  mode,
  isEditing = true,
  isDirty,
  isSaving = false,
  onChange,
  onSave,
  onDelete,
  onEdit,
  onCancel,
  onBack,
}) {
  const navigate = useNavigate();
  const pickerRef = useRef(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerKeyword, setPickerKeyword] = useState("");
  const [vocabEntries, setVocabEntries] = useState([]);
  const [isVocabLoading, setIsVocabLoading] = useState(true);
  const [vocabError, setVocabError] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      Placeholder.configure({
        placeholder: "寫下這個文法的用法、例句，或容易混淆的地方…",
      }),
    ],
    content: draft.content,
    editable: isEditing,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: "grammar-prose",
        "aria-label": "文法筆記內容",
        spellcheck: "false",
      },
    },
    onUpdate: ({ editor: instance }) => {
      onChange({ content: instance.getHTML() });
    },
  });

  useEffect(() => {
    if (editor && editor.isEditable !== isEditing) {
      editor.setEditable(isEditing, false);
    }
  }, [editor, isEditing]);

  useEffect(() => {
    if (!isPickerOpen) return undefined;

    function handlePointerDown(event) {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        setIsPickerOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isPickerOpen]);

  useEffect(() => {
    let cancelled = false;

    getVocabulary(draft.language)
      .then((data) => {
        if (cancelled) return;

        setVocabEntries(data);
        setVocabError("");
      })
      .catch((requestError) => {
        if (cancelled) return;

        setVocabEntries([]);
        setVocabError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsVocabLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [draft.language]);

  function toggleCategory(item) {
    const categories = draft.categories.includes(item)
      ? draft.categories.filter((category) => category !== item)
      : [...draft.categories, item];

    onChange({ categories });
  }

  // 移到陣列最前面，列表就會歸在這個分類底下
  function setPrimaryCategory(category) {
    onChange({
      categories: [
        category,
        ...draft.categories.filter((item) => item !== category),
      ],
    });
  }

  function toggleRelated(item) {
    const isRelated = draft.relatedVocab.some((related) =>
      sameVocab(related, item)
    );

    onChange({
      relatedVocab: isRelated
        ? draft.relatedVocab.filter((related) => !sameVocab(related, item))
        : [
            ...draft.relatedVocab,
            { id: item.id, term: item.term, language: item.language },
          ],
    });
  }

  async function openVocab(item) {
    if (isDirty && !(await onSave())) return;

    navigate(
      item.language === "ja" ? "/vocabulary/japanese" : "/vocabulary/english",
      { state: { entryTerm: item.term } }
    );
  }

  const relatedOptions = vocabEntries.filter((item) => {
    const searchableText =
      `${item.term} ${item.chineseExplanation ?? ""}`.toLowerCase();

    return searchableText.includes(pickerKeyword.trim().toLowerCase());
  });

  return (
    <div className="grammar-editor">
      <div className="grammar-editor-top">
        <div className="grammar-editor-top-left">
          <button type="button" className="grammar-back-button" onClick={onBack}>
            <ArrowLeft size={16} strokeWidth={1.9} />
            文法筆記
          </button>

          <span className="grammar-editor-top-divider" aria-hidden="true" />

          <span
            className={`grammar-editor-status ${isDirty ? "is-dirty" : ""}`}
          >
            {mode === "create"
              ? "新筆記"
              : isDirty
                ? "尚未儲存"
                : `已儲存 · ${formatUpdatedAt(draft.updatedAt)}`}
          </span>
        </div>

        <div className="grammar-editor-actions">
          {isEditing ? (
            <>
              {mode === "note" && (
                <button
                  type="button"
                  className="grammar-button-secondary"
                  onClick={onCancel}
                >
                  取消
                </button>
              )}

              <button
                type="button"
                className="grammar-button-primary"
                disabled={!isDirty || isSaving}
                onClick={onSave}
              >
                {isSaving
                  ? "儲存中…"
                  : mode === "create"
                    ? "建立筆記"
                    : "儲存"}
              </button>
            </>
          ) : isDeleteConfirmOpen ? (
            <div className="grammar-delete-confirm">
              <span>確定刪除？</span>

              <button
                type="button"
                className="grammar-button-danger"
                disabled={isSaving}
                onClick={onDelete}
              >
                刪除
              </button>

              <button
                type="button"
                className="grammar-button-secondary"
                onClick={() => setIsDeleteConfirmOpen(false)}
              >
                取消
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="grammar-icon-text-button"
                onClick={() => setIsDeleteConfirmOpen(true)}
              >
                <Trash2 size={15} strokeWidth={1.8} />
                刪除
              </button>

              <button
                type="button"
                className="grammar-button-primary"
                onClick={onEdit}
              >
                編輯
              </button>
            </>
          )}
        </div>
      </div>

      {isEditing ? (
        <input
          className="grammar-title-input"
          type="text"
          value={draft.title}
          placeholder="輸入標題"
          aria-label="文法標題"
          autoFocus={mode === "create"}
          spellCheck={false}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      ) : (
        <h1 className="grammar-title-view">{draft.title}</h1>
      )}

      <div className="grammar-meta">
        <div className="grammar-meta-group">
          <span className="grammar-meta-label">語言</span>

          <span
            className={`grammar-lang-badge grammar-language-value ${draft.language}`}
          >
            {LANGUAGE_LABELS[draft.language]}
          </span>
        </div>

        <div className="grammar-meta-group grammar-meta-grow">
          <span className="grammar-meta-label">分類</span>

          <div className="grammar-category-options">
            {isEditing
              ? getCategoriesForLanguage(draft.language).map((item) => {
                  const isActive = draft.categories.includes(item);

                  return (
                    <button
                      key={item}
                      type="button"
                      className={`grammar-category-chip grammar-tone-${getCategoryTone(item)} ${isActive ? "is-active" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => toggleCategory(item)}
                    >
                      {item}
                    </button>
                  );
                })
              : draft.categories.length > 0
                ? draft.categories.map((item) => (
                    <span
                      key={item}
                      className={`grammar-category-chip grammar-category-chip-view grammar-tone-${getCategoryTone(item)} is-active`}
                    >
                      {item}
                    </span>
                  ))
                : (
                    <span className="grammar-category-empty">未分類</span>
                  )}
          </div>

          {isEditing && draft.categories.length > 1 && (
            <label className="grammar-primary-category">
              <span>列表分組</span>

              <select
                value={draft.categories[0]}
                onChange={(event) =>
                  setPrimaryCategory(event.target.value)
                }
              >
                {draft.categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {isEditing && <EditorToolbar editor={editor} variant="grammar" />}

      <EditorContent editor={editor} />

      <section className="grammar-related">
        <div className="grammar-related-heading">
          <div>
            <span className="grammar-related-title">相關單字</span>

            <span className="grammar-related-count">
              {draft.relatedVocab.length}
            </span>
          </div>

          {isEditing && (
            <div className="grammar-related-picker" ref={pickerRef}>
              <button
                type="button"
                className="grammar-related-add"
                aria-expanded={isPickerOpen}
                onClick={() => setIsPickerOpen((previous) => !previous)}
              >
                <Plus size={14} strokeWidth={2} />
                加入單字
              </button>

              {isPickerOpen && (
                <div className="grammar-related-popover">
                  <div className="grammar-related-search">
                    <Search size={15} strokeWidth={1.8} />

                    <input
                      type="text"
                      value={pickerKeyword}
                      placeholder="搜尋單字…"
                      aria-label="搜尋單字"
                      autoFocus
                      spellCheck={false}
                      onChange={(event) =>
                        setPickerKeyword(event.target.value)
                      }
                    />
                  </div>

                  <div className="grammar-related-options">
                    {relatedOptions.map((item) => {
                      const isActive = draft.relatedVocab.some((related) =>
                        sameVocab(related, item)
                      );
                      const meaning = shortMeaning(item);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`grammar-related-option ${isActive ? "is-active" : ""}`}
                          onClick={() => toggleRelated(item)}
                        >
                          <span className="grammar-related-option-term">
                            {item.term}
                          </span>

                          <span className="grammar-related-option-meta">
                            {LANGUAGE_LABELS[item.language]}
                            {meaning && ` · ${meaning}`}
                          </span>

                          {isActive && <Check size={15} strokeWidth={2} />}
                        </button>
                      );
                    })}
                  </div>

                  {isVocabLoading ? (
                    <p className="grammar-related-empty">正在載入單字…</p>
                  ) : vocabError ? (
                    <p className="grammar-related-empty">{vocabError}</p>
                  ) : (
                    relatedOptions.length === 0 && (
                      <p className="grammar-related-empty">
                        找不到符合的單字。
                      </p>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {draft.relatedVocab.length > 0 ? (
          <div className="grammar-related-list">
            {draft.relatedVocab.map((item) => (
              <span
                key={item.id}
                className={`grammar-related-chip ${item.language}`}
              >
                <button
                  type="button"
                  className="grammar-related-chip-term"
                  title={`前往${LANGUAGE_LABELS[item.language]}單字`}
                  onClick={() => openVocab(item)}
                >
                  {item.term}
                  <Link2 size={12} strokeWidth={2} />
                </button>

                {isEditing && (
                  <button
                    type="button"
                    className="grammar-related-chip-remove"
                    aria-label={`移除 ${item.term}`}
                    onClick={() => toggleRelated(item)}
                  >
                    <X size={12} strokeWidth={2} />
                  </button>
                )}
              </span>
            ))}
          </div>
        ) : (
          <p className="grammar-related-empty-state">
            {isEditing
              ? "尚未連結單字。把這個文法和相關詞彙連起來，之後就能互相跳轉。"
              : "尚未連結單字。"}
          </p>
        )}
      </section>
    </div>
  );
}

export default GrammarEditor;
