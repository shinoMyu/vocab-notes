import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Link2, Plus, Search, X } from "lucide-react";

import { getVocabulary } from "../../../api/vocabulary";
import NoteEditor from "../../../components/NoteEditor";
import ParentNoteField from "../../../components/NoteEditor/ParentNoteField";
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
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerKeyword, setPickerKeyword] = useState("");
  const [vocabEntries, setVocabEntries] = useState([]);
  const [isVocabLoading, setIsVocabLoading] = useState(false);
  const [vocabError, setVocabError] = useState("");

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
    if (!isPickerOpen) return undefined;

    let cancelled = false;

    getVocabulary(draft.language)
      .then((data) => {
        if (cancelled) return;

        setVocabEntries(data);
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
  }, [isPickerOpen, draft.language]);

  const relatedOptions = useMemo(() => {
    const normalizedKeyword = pickerKeyword.trim().toLowerCase();

    return vocabEntries.filter((item) =>
      `${item.term} ${item.chineseExplanation ?? ""}`
        .toLowerCase()
        .includes(normalizedKeyword)
    );
  }, [vocabEntries, pickerKeyword]);

  function toggleCategory(item) {
    const categories = draft.categories.includes(item)
      ? draft.categories.filter((category) => category !== item)
      : [...draft.categories, item];

    onChange({ categories });
  }

  function togglePicker() {
    if (isPickerOpen) {
      setIsPickerOpen(false);
      return;
    }

    setIsVocabLoading(true);
    setVocabError("");
    setIsPickerOpen(true);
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
      { state: { entryId: item.id } }
    );
  }

  const meta = (
    <div className="note-meta">
      <div className="note-meta-group">
        <span className="note-meta-label">語言</span>

        <span
          className={`grammar-lang-badge grammar-language-value ${draft.language}`}
        >
          {LANGUAGE_LABELS[draft.language]}
        </span>
      </div>

      <div className="note-meta-group note-meta-grow">
        <span className="note-meta-label">分類</span>

        <div className="note-category-options">
          {isEditing
            ? getCategoriesForLanguage(draft.language).map((item) => {
                const isActive = draft.categories.includes(item);

                return (
                  <button
                    key={item}
                    type="button"
                    className={`note-category-chip note-tone-${getCategoryTone(item)} ${isActive ? "is-active" : ""}`}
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
                    className={`note-category-chip note-category-chip-view note-tone-${getCategoryTone(item)} is-active`}
                  >
                    {item}
                  </span>
                ))
              : (
                  <span className="note-category-empty">未分類</span>
                )}
        </div>

        {isEditing && draft.categories.length > 1 && (
          <label className="grammar-primary-category">
            <span>列表分組</span>

            <select
              value={draft.categories[0]}
              onChange={(event) => setPrimaryCategory(event.target.value)}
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

      <ParentNoteField
        noteType="GRAMMAR"
        basePath="/grammar"
        draft={draft}
        isEditing={isEditing}
        onChange={onChange}
      />
    </div>
  );

  const relatedSection = (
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
              onClick={togglePicker}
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
                    onChange={(event) => setPickerKeyword(event.target.value)}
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
  );

  return (
    <NoteEditor
      draft={draft}
      mode={mode}
      isEditing={isEditing}
      isDirty={isDirty}
      isSaving={isSaving}
      onChange={onChange}
      onSave={onSave}
      onDelete={onDelete}
      onEdit={onEdit}
      onCancel={onCancel}
      onBack={onBack}
      backLabel="文法筆記"
      titleLabel="文法標題"
      titlePlaceholder="輸入標題"
      contentPlaceholder="寫下這個文法的用法、例句，或容易混淆的地方…"
      proseLabel="文法筆記內容"
      meta={meta}
    >
      {relatedSection}
    </NoteEditor>
  );
}

export default GrammarEditor;
