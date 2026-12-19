import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { getLanguageMeta, getPartOfSpeechOptions, getVisibleInflections } from "../vocabularyMeta";
import useVocabularyForm, {
  buildPayloadForMeta,
  createFormFromEntry,
  isFormSubmittable,
} from "../hooks/useVocabularyForm";

import CounterpartsField from "./CounterpartsField";
import DetailSection from "./DetailSection";
import FrequencyRating from "./FrequencyRating";
import InflectionFields from "./InflectionFields";
import "./VocabularyDetail.css";

function VocabularyDetailEditor({ entry, onSave, onCancel }) {
  const meta = getLanguageMeta(entry.language);
  const posOptions = getPartOfSpeechOptions(entry.language);

  const {
    form,
    handleChange,
    updateField,
    togglePartOfSpeech,
    addCollocation,
    updateCollocation,
    removeCollocation,
    addCounterpart,
    updateCounterpart,
    removeCounterpart,
    addExample,
    updateExample,
    removeExample,
    updateInflection,
    moveItem,
  } = useVocabularyForm(() => createFormFromEntry(entry));

  // 拖曳排序狀態：field 區分搭配詞 / 例句兩個清單
  const [dragging, setDragging] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  // 語源是補充欄位，預設收合以縮短表單；已有內容時預設展開
  const [isEtymologyOpen, setIsEtymologyOpen] = useState(
    Boolean(entry.etymology?.trim())
  );

  function handleDragStart(field, id) {
    return (event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(
        "text/plain",
        JSON.stringify({ field, id })
      );
      setDragging({ field, id });
    };
  }

  function handleDragEnd() {
    setDragging(null);
    setDropTarget(null);
  }

  // 拖放目標列要擋同清單以外的拖曳物件
  function rowDragProps(field, id) {
    return {
      onDragOver: (event) => {
        if (!dragging || dragging.field !== field || dragging.id === id) {
          return;
        }

        event.preventDefault();
        event.dataTransfer.dropEffect = "move";

        // dragover 每秒會觸發數十次，目標沒變時回傳同一個狀態避免整張表單重繪
        setDropTarget((current) =>
          current && current.field === field && current.id === id
            ? current
            : { field, id }
        );
      },
      onDragLeave: () => {
        setDropTarget((current) =>
          current && current.field === field && current.id === id
            ? null
            : current
        );
      },
      onDrop: (event) => {
        event.preventDefault();

        try {
          const data = JSON.parse(event.dataTransfer.getData("text/plain"));

          if (data.field === field) moveItem(field, data.id, id);
        } catch {
          // 非本表單產生的拖曳物件，忽略
        }

        setDragging(null);
        setDropTarget(null);
      },
    };
  }

  function dragClassName(field, id, baseClass) {
    const classes = [baseClass];

    if (dragging && dragging.field === field && dragging.id === id) {
      classes.push("is-dragging");
    }

    if (dropTarget && dropTarget.field === field && dropTarget.id === id) {
      classes.push("is-drop-target");
    }

    return classes.join(" ");
  }

  const dragHandleProps = (field, id) => ({
    className: "detail-edit-drag",
    title: "拖曳排序",
    draggable: true,
    onDragStart: handleDragStart(field, id),
    onDragEnd: handleDragEnd,
  });

  function handleSubmit(event) {
    event.preventDefault();

    if (!isFormSubmittable(form)) return;

    onSave(buildPayloadForMeta(form, meta));
  }

  const visibleInflections = getVisibleInflections(
    entry.language,
    form.partOfSpeech,
    form.inflections
  );

  return (
    <form
      className="vocabulary-detail detail-edit-form"
      onSubmit={handleSubmit}
    >
      <div className="detail-actions">
        <span className="language-badge">{meta.badge}</span>
      </div>

      <header className="detail-word-heading">
        <input
          className="detail-edit-term"
          name="term"
          value={form.term}
          onChange={handleChange}
          placeholder={meta.termPlaceholder}
          aria-label="單字"
          required
        />

        <input
          className="detail-edit-pronunciation"
          name="pronunciation"
          value={form.pronunciation}
          onChange={handleChange}
          placeholder={meta.pronunciationEditPlaceholder}
          aria-label="發音"
        />

        <div className="detail-edit-group">
          <span className="detail-edit-group-label">
            {meta.posLabel}
            <small>可複選</small>
          </span>

          <div className="detail-edit-pos">
            {posOptions.map((option) => {
              const checked = form.partOfSpeech.includes(option.value);

              return (
                <label
                  key={option.value}
                  className={`detail-tag detail-edit-tag ${checked ? "is-checked" : ""
                    }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePartOfSpeech(option.value)}
                  />
                  {option.value}
                  {option.label !== option.value && (
                    <span>{option.label}</span>
                  )}
                </label>
              );
            })}
          </div>
        </div>

        <div className="detail-edit-group">
          <span className="detail-edit-group-label">
            ネイティブが会話で使用する頻度
          </span>

          <FrequencyRating
            variant="detail"
            value={form.frequencyRating}
            onChange={(value) => updateField("frequencyRating", value)}
          />
        </div>

        <CounterpartsField
          variant="detail"
          meta={meta}
          counterparts={form.counterparts}
          onUpdate={updateCounterpart}
          onRemove={removeCounterpart}
          onAdd={addCounterpart}
        />
      </header>

      <div className="detail-sections">
        <DetailSection id="meaning" jaLabel="意味" zhLabel="中文解釋">
          <textarea
            className="detail-edit-textarea"
            name="chineseExplanation"
            value={form.chineseExplanation}
            onChange={handleChange}
            rows={3}
            aria-label="中文解釋"
            required
          />
        </DetailSection>

        {meta.hasEtymology && (
          <details
            className="detail-section section-etymology is-collapsible"
            open={isEtymologyOpen}
            onToggle={(event) =>
              setIsEtymologyOpen(event.currentTarget.open)
            }
          >
            <summary className="detail-section-title">
              <ChevronDown
                size={18}
                className="detail-section-caret"
                aria-hidden="true"
              />
              <span className="section-label-ja">語源</span>
              <span className="section-label-zh">字源與構詞</span>
            </summary>

            <textarea
              className="detail-edit-textarea"
              name="etymology"
              value={form.etymology}
              onChange={handleChange}
              rows={3}
              placeholder="記錄單字的來源、字根或構詞方式（選填）"
              aria-label="語源"
            />
          </details>
        )}

        {meta.hasCollocations && (
          <DetailSection
            id="collocation"
            jaLabel="Collocation"
            zhLabel="常見搭配"
          >
            <div className="detail-edit-list">
              {form.collocations.map((item, index) => (
                <div
                  className={dragClassName("collocations", item.id, "detail-edit-row")}
                  key={item.id}
                  {...rowDragProps("collocations", item.id)}
                >
                  <span {...dragHandleProps("collocations", item.id)}>⋮⋮</span>

                  <input
                    className="detail-edit-input"
                    value={item.phrase}
                    onChange={(event) =>
                      updateCollocation(item.id, "phrase", event.target.value)
                    }
                    placeholder={`搭配詞 ${index + 1}`}
                    aria-label={`搭配詞 ${index + 1}`}
                  />
                  <input
                    className="detail-edit-input"
                    value={item.explanation}
                    onChange={(event) =>
                      updateCollocation(
                        item.id,
                        "explanation",
                        event.target.value
                      )
                    }
                    placeholder="中文說明（選填）"
                    aria-label={`搭配詞 ${index + 1} 的中文說明`}
                  />
                  <button
                    type="button"
                    className="detail-edit-remove"
                    onClick={() => removeCollocation(item.id)}
                    aria-label={`刪除搭配詞 ${index + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="detail-edit-add"
              onClick={() => addCollocation()}
            >
              + 新增搭配詞
            </button>
          </DetailSection>
        )}

        <DetailSection id="example" jaLabel="例文" zhLabel="例句與翻譯">
          <div className="detail-edit-list">
            {form.examples.map((item, index) => (
              <div
                className={dragClassName("examples", item.id, "detail-edit-example")}
                key={item.id}
              >
                <div
                  className="detail-edit-example-heading"
                  {...rowDragProps("examples", item.id)}
                >
                  <span {...dragHandleProps("examples", item.id)}>⋮⋮</span>
                  <span>例句 {index + 1}</span>
                  <button
                    type="button"
                    className="detail-edit-remove-text"
                    onClick={() => removeExample(item.id)}
                  >
                    刪除
                  </button>
                </div>

                <textarea
                  className="detail-edit-textarea"
                  value={item.sentence}
                  onChange={(event) =>
                    updateExample(item.id, "sentence", event.target.value)
                  }
                  rows={2}
                  placeholder={meta.examplePlaceholder}
                  aria-label={`例句 ${index + 1}`}
                />

                <textarea
                  className="detail-edit-textarea detail-edit-translation"
                  value={item.translation}
                  onChange={(event) =>
                    updateExample(
                      item.id,
                      "translation",
                      event.target.value
                    )
                  }
                  rows={2}
                  placeholder="中文翻譯（選填）"
                  aria-label={`翻譯 ${index + 1}`}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            className="detail-edit-add"
            onClick={() => addExample()}
          >
            + 新增例句
          </button>
        </DetailSection>

        <DetailSection
          id="notes"
          jaLabel="自由記述"
        >
          {(visibleInflections.length > 0 || entry.language === "en") && (
            <InflectionFields
              variant="detail"
              inflections={visibleInflections}
              onInflectionChange={updateInflection}
              showKatakana={entry.language === "en"}
              katakana={form.katakana}
              onKatakanaChange={handleChange}
            />
          )}

          <textarea
            className="detail-edit-textarea"
            name="usageNotes"
            value={form.usageNotes}
            onChange={handleChange}
            rows={5}
            placeholder="使用時的注意事項、相似表達或其他補充內容（選填）"
            aria-label="其他重要事項"
          />
        </DetailSection>
      </div>

      <div className="detail-edit-footer">
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
        >
          取消
        </button>
        <button type="submit" className="primary-button">
          儲存
        </button>
      </div>
    </form>
  );
}

export default VocabularyDetailEditor;
