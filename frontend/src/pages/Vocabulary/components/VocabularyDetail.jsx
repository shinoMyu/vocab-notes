import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { getNotesByVocabulary } from "../../../api/notes";
import {
  confirmRecommendation,
  generateRecommendations,
  getRecommendations,
  ignoreRecommendation,
} from "../../../api/vocabulary";
import VocabularyDetailEditor from "./VocabularyDetailEditor";
import DetailSection from "./DetailSection";
import {
  getFrequencyBucket,
  getLanguageMeta,
  getPartOfSpeechLabel,
  getSuruVerbBase,
} from "../vocabularyMeta";
import { getColorStyle, getDerivedTag, getTagColorStyle } from "../tagUtils";
import "./VocabularyDetail.css";

function formatSimilarity(score) {
  return Number(score ?? 0).toFixed(3);
}

// 在例句中把目標單字標示出來
function highlightTerm(sentence, term) {
  if (!term || !sentence) return sentence;

  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${escaped})`, "gi");
  const parts = sentence.split(pattern);

  if (parts.length === 1) return sentence;

  return parts.map((part, index) =>
    part.toLowerCase() === term.toLowerCase() ? (
      <mark key={index}>{part}</mark>
    ) : (
      part
    )
  );
}

function VocabularyDetail({
  entry,
  tagColors,
  isEditing,
  hasPrev,
  hasNext,
  positionIndex,
  positionTotal,
  onPrev,
  onNext,
  onSave,
  onCancel,
  onEdit,
  onOpenCounterpart,
  onDelete,
  onClose,
}) {
  const [confirmingId, setConfirmingId] = useState(null);
  const isConfirmingDelete = confirmingId === entry.id;

  const [relatedNotesState, setRelatedNotesState] = useState({
    entryId: null,
    notes: [],
  });

  const collocationListRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    getNotesByVocabulary(entry.id)
      .then((data) => {
        if (cancelled) return;

        setRelatedNotesState({ entryId: entry.id, notes: data });
      })
      .catch(() => {
        if (cancelled) return;

        setRelatedNotesState({ entryId: entry.id, notes: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [entry.id]);

  const relatedNotes =
    relatedNotesState.entryId === entry.id
      ? relatedNotesState.notes.filter(
          (note) => note.noteType === "GRAMMAR"
        )
      : [];

  const [recommendationState, setRecommendationState] = useState({
    entryId: null,
    confirmed: [],
    pending: [],
    error: null,
  });
  const [isGeneratingRecommendations, setIsGeneratingRecommendations] =
    useState(false);
  const [recommendationNotice, setRecommendationNotice] = useState(null);
  const [busyRelationId, setBusyRelationId] = useState(null);

  useEffect(() => {
    // 編輯中不重新載入，儲存後回到檢視模式時再同步後端狀態
    if (isEditing) return undefined;

    let cancelled = false;

    getRecommendations(entry.id)
      .then((data) => {
        if (cancelled) return;

        setRecommendationState({
          entryId: entry.id,
          confirmed: data?.confirmed ?? [],
          pending: data?.pending ?? [],
          error: null,
        });
        setRecommendationNotice(null);
      })
      .catch((error) => {
        if (cancelled) return;

        setRecommendationState({
          entryId: entry.id,
          confirmed: [],
          pending: [],
          error: error?.message || "無法載入關聯推薦",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [entry.id, isEditing]);

  const recommendationsReady = recommendationState.entryId === entry.id;
  const recommendations = recommendationsReady
    ? recommendationState
    : { confirmed: [], pending: [], error: null };
  const isLoadingRecommendations = !recommendationsReady;

  async function handleGenerateRecommendations() {
    if (isGeneratingRecommendations) return;

    setIsGeneratingRecommendations(true);

    try {
      const data = await generateRecommendations(entry.id);
      const pending = data?.pending ?? [];

      setRecommendationState({
        entryId: entry.id,
        confirmed: data?.confirmed ?? [],
        pending,
        error: null,
      });
      setRecommendationNotice(
        pending.length === 0
          ? "已重新計算，目前沒有分數達到相似度門檻的推薦詞條。新增更多詞條或補充釋義後可能會有新結果。"
          : null
      );
    } catch (error) {
      setRecommendationState((previous) => ({
        entryId: entry.id,
        confirmed: previous.entryId === entry.id ? previous.confirmed : [],
        pending: previous.entryId === entry.id ? previous.pending : [],
        error: error?.message || "無法產生關聯推薦",
      }));
      setRecommendationNotice(null);
    } finally {
      setIsGeneratingRecommendations(false);
    }
  }

  async function handleConfirmRecommendation(relationId) {
    if (busyRelationId !== null) return;

    setBusyRelationId(relationId);

    try {
      const confirmedItem = await confirmRecommendation(relationId);

      setRecommendationState((previous) => {
        if (previous.entryId !== entry.id) return previous;

        return {
          ...previous,
          pending: previous.pending.filter(
            (item) => item.relationId !== relationId
          ),
          confirmed: [
            ...previous.confirmed,
            { ...confirmedItem, confirmed: true },
          ].sort(
            (first, second) =>
              (second.similarityScore ?? 0) - (first.similarityScore ?? 0)
          ),
          error: null,
        };
      });
    } catch (error) {
      setRecommendationState((previous) =>
        previous.entryId === entry.id
          ? { ...previous, error: error?.message || "無法確認這筆推薦" }
          : previous
      );
    } finally {
      setBusyRelationId(null);
    }
  }

  async function handleIgnoreRecommendation(relationId) {
    if (busyRelationId !== null) return;

    setBusyRelationId(relationId);

    try {
      await ignoreRecommendation(relationId);

      setRecommendationState((previous) =>
        previous.entryId === entry.id
          ? {
              ...previous,
              pending: previous.pending.filter(
                (item) => item.relationId !== relationId
              ),
              error: null,
            }
          : previous
      );
    } catch (error) {
      setRecommendationState((previous) =>
        previous.entryId === entry.id
          ? { ...previous, error: error?.message || "無法忽略這筆推薦" }
          : previous
      );
    } finally {
      setBusyRelationId(null);
    }
  }

  useEffect(() => {
    const list = collocationListRef.current;
    if (!list) return;

    // 超過半欄寬的搭配自動佔滿整列，讓片語與解釋排在同一行
    function updateSpans() {
      const halfWidth = list.clientWidth / 2 - 10;

      for (const item of list.children) {
        // 暫時禁止折行，量出片語與解釋排在同一行所需的寬度
        const previousWrap = item.style.flexWrap;
        item.style.flexWrap = "nowrap";

        const phrase = item.querySelector(":scope > strong");
        const explanation = item.querySelector(":scope > span");

        const naturalWidth =
          (phrase?.offsetWidth ?? 0) +
          (explanation ? explanation.offsetWidth + 8 : 0);

        item.style.flexWrap = previousWrap;
        item.style.gridColumn = naturalWidth > halfWidth ? "1 / -1" : "";
      }
    }

    updateSpans();

    const observer = new ResizeObserver(updateSpans);
    observer.observe(list);

    return () => observer.disconnect();
  }, [entry.id, isEditing]);

  if (isEditing) {
    return (
      <VocabularyDetailEditor
        key={entry.id}
        entry={entry}
        onSave={onSave}
        onCancel={onCancel}
      />
    );
  }

  const meta = getLanguageMeta(entry.language);

  const frequency = getFrequencyBucket(entry.frequencyRating);

  const derivedTag = getDerivedTag(entry.frequencyRating);

  const inflectionRows = (entry.inflections ?? []).filter(
    (item) => item.label && (item.value ?? "").trim()
  );

  const suruVerbBase = getSuruVerbBase(
    entry.language,
    entry.term,
    entry.partOfSpeech
  );

  const sections = [
    {
      id: "meaning",
      jaLabel: "意味",
      zhLabel: "中文解釋",
      content: entry.chineseExplanation ? (
        <p className="detail-body detail-body-primary">
          {entry.chineseExplanation}
        </p>
      ) : null,
    },
    {
      id: "etymology",
      jaLabel: "語源",
      zhLabel: "字源與構詞",
      // 語源是補充資訊，預設收合，點標題展開
      collapsible: true,
      content: entry.etymology ? (
        <p className="detail-body">{entry.etymology}</p>
      ) : null,
    },
    {
      id: "collocation",
      jaLabel: "Collocation",
      zhLabel: "常見搭配詞",
      content:
        (entry.collocations ?? []).length > 0 ? (
          <ul className="collocation-list" ref={collocationListRef}>
            {entry.collocations.map((item, index) => (
              <li
                className="collocation-item"
                key={item.id ?? `${item.phrase}-${index}`}
              >
                <strong>{item.phrase}</strong>
                {item.explanation && <span>{item.explanation}</span>}
              </li>
            ))}
          </ul>
        ) : null,
    },
    {
      id: "example",
      jaLabel: "例文",
      zhLabel: "例句與翻譯",
      content:
        (entry.examples ?? []).length > 0 ? (
          <div className="example-list">
            {entry.examples.map((item, index) => (
              <div
                className="example-item"
                key={item.id ?? `${item.sentence}-${index}`}
              >
                <p className="example-text-line">
                  <span className="example-text">
                    {highlightTerm(item.sentence, entry.term)}
                  </span>
                </p>
                {item.translation && (
                  <p className="example-translation">{item.translation}</p>
                )}
              </div>
            ))}
          </div>
        ) : null,
    },
    {
      id: "notes",
      jaLabel: "自由記述",
      content:
        inflectionRows.length > 0 || entry.usageNotes || entry.katakana ? (
          <>
            {inflectionRows.length > 0 && suruVerbBase && (
              <p className="inflection-hint">
                「{suruVerbBase}」是サ変動詞，以下詞形皆為「する」的活用
              </p>
            )}

            {inflectionRows.length > 0 && (
              <dl className="inflection-list">
                {inflectionRows.map((item) => (
                  <div className="inflection-item" key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {entry.usageNotes && (
              <p className="detail-body">{entry.usageNotes}</p>
            )}

            {entry.katakana && (
              <dl className="inflection-list">
                <div className="inflection-item">
                  <dt>片假名</dt>
                  <dd>{entry.katakana}</dd>
                </div>
              </dl>
            )}
          </>
        ) : null,
    },
    {
      id: "recommendations",
      jaLabel: "関連推薦",
      zhLabel: "跨語言關聯推薦",
      content: (
        <div className="recommendation-panel">
          <div className="recommendation-toolbar">
            <p className="recommendation-hint">
              依中文釋義計算 TF-IDF 餘弦相似度，找出另一語言中意思相近的詞條；這與標題列的對應詞不同，確認後只會列為已確認關聯，不會寫入對應詞。
            </p>
            <button
              type="button"
              className="recommendation-generate"
              onClick={handleGenerateRecommendations}
              disabled={
                isLoadingRecommendations || isGeneratingRecommendations
              }
            >
              {isGeneratingRecommendations ? "計算中…" : "產生推薦"}
            </button>
          </div>

          {recommendations.error && (
            <p className="recommendation-error" role="alert">
              {recommendations.error}
            </p>
          )}

          {isLoadingRecommendations ? (
            <p className="recommendation-empty">正在載入推薦…</p>
          ) : (
            <>
              {recommendations.confirmed.length > 0 && (
                <div className="recommendation-group">
                  <span className="recommendation-group-label">
                    已確認關聯
                  </span>
                  <ul className="recommendation-confirmed-list">
                    {recommendations.confirmed.map((item) => (
                      <li key={item.relationId}>
                        <button
                          type="button"
                          className="related-chip"
                          onClick={() =>
                            onOpenCounterpart({
                              id: item.entryId,
                              term: item.term,
                              language: item.language,
                            })
                          }
                          title={`前往 ${item.term}`}
                        >
                          {item.term} ↗
                        </button>
                        <span className="recommendation-score">
                          <span className="recommendation-score-label">
                            相似度
                          </span>
                          <span className="recommendation-score-value">
                            {formatSimilarity(item.similarityScore)}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {recommendations.pending.length > 0 ? (
                <ul className="recommendation-list">
                  {recommendations.pending.map((item) => {
                    const itemLanguage = getLanguageMeta(item.language);
                    const isBusy = busyRelationId === item.relationId;

                    return (
                      <li
                        className="recommendation-item"
                        key={item.relationId}
                      >
                        <div className="recommendation-target">
                          <button
                            type="button"
                            className="recommendation-term"
                            onClick={() =>
                              onOpenCounterpart({
                                id: item.entryId,
                                term: item.term,
                                language: item.language,
                              })
                            }
                            title={`前往 ${item.term}`}
                          >
                            {item.term} ↗
                          </button>
                          <span className="recommendation-language">
                            {itemLanguage.name}
                          </span>
                        </div>

                        {item.chineseExplanation && (
                          <p className="recommendation-explanation">
                            {item.chineseExplanation}
                          </p>
                        )}

                        <div className="recommendation-meta">
                          <span className="recommendation-score">
                            <span className="recommendation-score-label">
                              相似度
                            </span>
                            <span className="recommendation-score-value">
                              {formatSimilarity(item.similarityScore)}
                            </span>
                          </span>

                          <div className="recommendation-actions">
                            <button
                              type="button"
                              className="recommendation-confirm"
                              onClick={() =>
                                handleConfirmRecommendation(item.relationId)
                              }
                              disabled={isBusy}
                              aria-label={`確認與 ${item.term} 的關聯`}
                            >
                              確認
                            </button>
                            <button
                              type="button"
                              className="recommendation-ignore"
                              onClick={() =>
                                handleIgnoreRecommendation(item.relationId)
                              }
                              disabled={isBusy}
                              aria-label={`忽略與 ${item.term} 的關聯`}
                            >
                              忽略
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : recommendationNotice ? (
                <p className="recommendation-notice" role="status">
                  {recommendationNotice}
                </p>
              ) : (
                <p className="recommendation-empty">
                  {recommendations.confirmed.length > 0
                    ? "目前沒有其他待確認的推薦。"
                    : "目前沒有推薦關聯，點「產生推薦」依中文釋義找出相似詞條。"}
                </p>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      id: "related-notes",
      jaLabel: "関連文法",
      zhLabel: "相關文法筆記",
      content:
        relatedNotes.length > 0 ? (
          <ul className="related-note-list">
            {relatedNotes.map((note) => {
              const noteLanguage = getLanguageMeta(note.language);

              return (
                <li key={note.id}>
                  <Link
                    to={`/grammar/${note.id}`}
                    className="related-note-link"
                  >
                    <span className="related-note-lang">
                      {noteLanguage.name}
                    </span>
                    <span className="related-note-title">{note.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null,
    },
  ];

  return (
    <article className="vocabulary-detail">
      <div className="detail-actions">
        <div className="detail-actions-left">
          <span className="language-badge">{meta.badge}</span>

          {positionTotal > 1 && (
            <div className="detail-pager" role="group" aria-label="切換單字">
              <button
                type="button"
                className="pager-button"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label="上一個單字"
                aria-keyshortcuts="ArrowLeft"
                title="上一個單字（←）"
              >
                <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
              </button>

              <span
                className="pager-count"
                aria-label={`第 ${positionIndex} 個，共 ${positionTotal} 個`}
              >
                {positionIndex} / {positionTotal}
              </span>

              <button
                type="button"
                className="pager-button"
                onClick={onNext}
                disabled={!hasNext}
                aria-label="下一個單字"
                aria-keyshortcuts="ArrowRight"
                title="下一個單字（→）"
              >
                <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="detail-action-buttons">
          {isConfirmingDelete ? (
            <div className="detail-delete-confirm" role="alert">
              <span>確定刪除這個單字？</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setConfirmingId(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="delete-button"
                onClick={() => onDelete(entry.id)}
              >
                刪除
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="secondary-button"
                onClick={onEdit}
              >
                編輯
              </button>
              <button
                type="button"
                className="delete-button"
                onClick={() => setConfirmingId(entry.id)}
              >
                刪除
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={onClose}
                aria-label="關閉詳情"
              >
                ×
              </button>
            </>
          )}
        </div>
      </div>

      <header className="detail-word-heading">
        <h2 className="detail-word">{entry.term}</h2>

        {entry.pronunciation && (
          <p className="detail-pronunciation">{entry.pronunciation}</p>
        )}

        <div className="detail-heading-meta">
          {(entry.partOfSpeech ?? []).length > 0 && (
            <span className="detail-tags">
              {entry.partOfSpeech.map((pos) => {
                const label = getPartOfSpeechLabel(entry.language, pos);

                return (
                  <span key={pos} className="detail-tag">
                    {pos}
                    {label !== pos && (
                      <span className="detail-tag-label">{label}</span>
                    )}
                  </span>
                );
              })}
            </span>
          )}

          <div className="detail-usage-meta">
            {frequency && (
              <span
                className={`detail-freq ${frequency.className}`}
                title={`${frequency.label}（頻度 ${entry.frequencyRating}）`}
              >
                <i />
                {frequency.label}
                <em className="freq-range">頻度 {entry.frequencyRating}</em>
              </span>
            )}

            {(entry.counterparts ?? []).map((counterpart) => (
              <button
                key={counterpart.id ?? `legacy-${counterpart.term}`}
                type="button"
                className="related-chip"
                onClick={() => onOpenCounterpart(counterpart)}
                title={`前往 ${counterpart.term}`}
              >
                {meta.counterpartShortBadge}｜{counterpart.term} ↗
              </button>
            ))}

            {derivedTag && (
              <span
                className="detail-tag-chip"
                style={getTagColorStyle(tagColors, derivedTag)}
                title="依使用頻度自動分類"
              >
                {derivedTag}
              </span>
            )}

            {(entry.tags ?? []).map((tag) => (
              <span
                key={tag.id}
                className="detail-tag-chip"
                style={getColorStyle(tag.color)}
              >
                {tag.name}
              </span>
            ))}
          </div>
        </div>
      </header>

      <div className="detail-sections">
        {sections.map((section) => {
          if (!section.content) return null;

          if (section.collapsible) {
            return (
              <details
                key={section.id}
                className={`detail-section section-${section.id} is-collapsible`}
              >
                <summary className="detail-section-title">
                  <ChevronDown
                    size={18}
                    className="detail-section-caret"
                    aria-hidden="true"
                  />
                  <span className="section-label-ja">{section.jaLabel}</span>
                  <span className="section-label-zh">{section.zhLabel}</span>
                </summary>
                {section.content}
              </details>
            );
          }

          return (
            <DetailSection
              key={section.id}
              id={section.id}
              jaLabel={section.jaLabel}
              zhLabel={section.zhLabel}
            >
              {section.content}
            </DetailSection>
          );
        })}
      </div>
    </article>
  );
}

export default VocabularyDetail;
