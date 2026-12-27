import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, Code2 } from "lucide-react";

import SearchBar from "../../components/SearchBar";
import { searchVocabulary } from "../../api/search";
import { homeCategories as knowledgeCategories } from "../../data/navigationData";
import { getRecentNotes } from "../../utils/recentNotes";
import { getLanguageMeta } from "../Vocabulary/vocabularyMeta";

import "./index.css";

const SEARCH_DEBOUNCE_MS = 300;

const NOTE_TYPE_LABELS = {
  GRAMMAR: "文法筆記",
  PROGRAMMING: "程式筆記",
  GENERAL: "一般筆記",
};

const SEARCH_SOURCES = [
  { value: "vocabulary", label: "詞條" },
  { value: "note", label: "筆記" },
  { value: "all", label: "全部" },
];

const SOURCE_EMPTY_LABELS = {
  vocabulary: "詞條",
  note: "筆記",
  all: "詞條或筆記",
};

function formatScore(score) {
  if (score == null || Number.isNaN(Number(score))) {
    return null;
  }

  return Number(score).toFixed(3);
}

function searchRequestKey(query, mode, source, reloadToken) {
  return `${query}\u0000${mode}\u0000${source}\u0000${reloadToken}`;
}

function Home() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const modeParam = searchParams.get("mode");
  const mode =
    modeParam === "keyword" || modeParam === "hybrid" ? modeParam : "bm25";
  const sourceParam = searchParams.get("source");
  const source =
    sourceParam === "note" || sourceParam === "all" ? sourceParam : "vocabulary";

  const [draft, setDraft] = useState(query);
  const [isComposing, setIsComposing] = useState(false);
  const [searchState, setSearchState] = useState({
    key: null,
    results: [],
    total: 0,
    error: "",
  });
  const [reloadToken, setReloadToken] = useState(0);
  const [recentNotes] = useState(getRecentNotes);

  // 網址 query 被外部改變時（上一頁、重試等）同步回輸入框
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);

    if (draft.trim() !== query) {
      setDraft(query);
    }
  }

  const requestKey = searchRequestKey(query, mode, source, reloadToken);

  useEffect(() => {
    if (!query) return undefined;

    let cancelled = false;

    // limit 20 對應後端 VocabularySearchService.DEFAULT_LIMIT
    searchVocabulary({
      q: query,
      mode,
      source: source === "all" ? undefined : source,
      limit: 20,
    })
      .then((data) => {
        if (cancelled) return;

        setSearchState({
          key: requestKey,
          results: data.results ?? [],
          total: data.total ?? 0,
          error: "",
        });
      })
      .catch((requestError) => {
        if (cancelled) return;

        setSearchState({
          key: requestKey,
          results: [],
          total: 0,
          error: requestError.message,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [query, mode, source, requestKey]);

  const updateSearch = useCallback(
    (nextQuery, nextMode = mode, nextSource = source, { replace = false } = {}) => {
      const keyword = nextQuery.trim();

      if (!keyword) {
        if (query) {
          setSearchParams({}, { replace });
        }
        return;
      }

      if (keyword === query && nextMode === mode && nextSource === source) {
        return;
      }

      const next = new URLSearchParams();
      next.set("q", keyword);
      next.set("mode", nextMode);
      next.set("source", nextSource);
      setSearchParams(next, { replace });
    },
    [mode, query, setSearchParams, source]
  );

  // 打字時延遲送出查詢；輸入法組字期間先不查，避免送出半成品拼音或假名
  useEffect(() => {
    const keyword = draft.trim();

    if (isComposing || keyword === query) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      updateSearch(keyword, mode, source, { replace: true });
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [draft, isComposing, mode, query, source, updateSearch]);

  function openResult(item) {
    if (item.source === "note") {
      if (item.noteType === "GRAMMAR") {
        navigate(`/grammar/${item.id}`);
      } else if (item.noteType === "PROGRAMMING") {
        navigate(`/programming/${item.id}`);
      } else {
        navigate("/notes", { state: { focusNoteId: item.id } });
      }

      return;
    }

    const path =
      item.language === "ja" ? "/vocabulary/japanese" : "/vocabulary/english";

    navigate(path, { state: { entryId: item.id } });
  }

  const hasQuery = query.length > 0;
  const isCurrent = hasQuery && searchState.key === requestKey;
  const isLoading = hasQuery && !isCurrent;
  const results = isCurrent ? searchState.results : [];
  const total = isCurrent ? searchState.total : 0;
  const error = isCurrent ? searchState.error : "";

  return (
    <div className="home-page">
      <section className="home-intro">
        <p className="home-eyebrow">PERSONAL KNOWLEDGE SPACE</p>

        <h1>我的知識庫</h1>

        <p className="home-description">
          搜尋英文、日文詞條、中文釋義與文法、程式、一般筆記。結果依相關度排在這一頁。
        </p>
      </section>

      <SearchBar
        value={draft}
        onChange={(value) => {
          setDraft(value);

          if (!value.trim() && !isComposing) {
            updateSearch("", mode, source, { replace: true });
          }
        }}
        onCompositionStart={() => setIsComposing(true)}
        onCompositionEnd={() => setIsComposing(false)}
        placeholder="搜尋詞條、中文釋義或筆記"
        ariaLabel="搜尋詞條與筆記"
        onSubmit={(keyword) => {
          if (isComposing) return;
          updateSearch(keyword, mode, source);
        }}
      />

      {hasQuery && (
        <div className="home-search-tools">
          <div className="home-filter-groups">
            <div className="home-scope" role="group" aria-label="搜尋範圍">
              <span className="home-filter-label">範圍</span>
              {SEARCH_SOURCES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={source === option.value ? "is-active" : ""}
                  onClick={() => updateSearch(query, mode, option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="home-mode" role="group" aria-label="排序方式">
              <span className="home-filter-label">排序</span>
              <button
                type="button"
                className={mode === "keyword" ? "is-active" : ""}
                onClick={() => updateSearch(query, "keyword", source)}
              >
                關鍵字比對
              </button>
              <button
                type="button"
                className={mode === "bm25" ? "is-active" : ""}
                onClick={() => updateSearch(query, "bm25", source)}
              >
                BM25 相關度
              </button>
              <button
                type="button"
                className={mode === "hybrid" ? "is-active" : ""}
                onClick={() => updateSearch(query, "hybrid", source)}
              >
                混合排序
              </button>
            </div>
          </div>

          {!error && (
            <p className="home-result-count" aria-live="polite">
              {isLoading ? "正在檢索…" : `共 ${total} 筆`}
            </p>
          )}
        </div>
      )}

      {hasQuery && error && (
        <div className="home-search-state" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
            再試一次
          </button>
        </div>
      )}

      {hasQuery && !isLoading && !error && results.length === 0 && (
        <p className="home-search-state">
          沒有找到與「{query}」相關的{SOURCE_EMPTY_LABELS[source]}。
        </p>
      )}

      {hasQuery && !error && results.length > 0 && (
        <ul className="home-results">
          {results.map((item) => {
            const isNote = item.source === "note";
            const language = getLanguageMeta(item.language);
            const typeLabel = isNote
              ? NOTE_TYPE_LABELS[item.noteType] ?? "知識筆記"
              : language.name;
            const score = formatScore(item.score);

            return (
              <li key={`${item.source}-${item.id}`}>
                <button
                  type="button"
                  className="home-result"
                  onClick={() => openResult(item)}
                >
                  <span className="home-result-main">
                    <span className="home-result-term">{item.term}</span>
                    <span className="home-result-language">{typeLabel}</span>
                  </span>

                  <span className="home-result-explanation">
                    {item.chineseExplanation}
                  </span>

                  {score && (
                    <span className="home-result-score">
                      <span className="home-result-score-label">
                        {mode === "keyword"
                          ? "關鍵字"
                          : mode === "hybrid"
                            ? "混合"
                            : "BM25"}
                      </span>
                      <span className="home-result-score-value">{score}</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!hasQuery && (
        <section className="home-section">
          <div className="section-heading">
            <h2>知識分類</h2>
            <p>Knowledge Library</p>
          </div>

          <div className="category-grid">
            {knowledgeCategories.map((category) => {
              const Icon = category.icon;

              return (
                <Link
                  to={category.path}
                  className="category-card"
                  key={category.path}
                >
                  <div className="category-icon">
                    <Icon size={22} strokeWidth={1.8} />
                  </div>

                  <div className="category-content">
                    <h3>{category.label}</h3>

                    <span className="category-subtitle">{category.subtitle}</span>

                    <p>{category.description}</p>
                  </div>

                  <span className="category-arrow">→</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {!hasQuery && recentNotes.length > 0 && (
        <section className="home-section">
          <div className="section-heading">
            <h2>最近查看</h2>
            <p>Recently Viewed</p>
          </div>

          <ul className="recent-note-list">
            {recentNotes.map((note) => {
              const isGrammar = note.noteType === "GRAMMAR";
              const Icon = isGrammar ? BookOpen : Code2;

              return (
                <li key={note.path}>
                  <Link to={note.path} className="recent-note-card">
                    <span className="recent-note-icon">
                      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                    </span>

                    <span className="recent-note-body">
                      <span className="recent-note-title">{note.title}</span>

                      <span className="recent-note-meta">
                        <span>{isGrammar ? "文法筆記" : "程式筆記"}</span>

                        {note.category && (
                          <span className="recent-note-category">
                            {note.category}
                          </span>
                        )}
                      </span>
                    </span>

                    <span className="recent-note-arrow" aria-hidden="true">
                      →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export default Home;
