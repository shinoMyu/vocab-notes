import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";

import SearchBar from "../../components/SearchBar";
import { searchVocabulary } from "../../api/search";
import { homeCategories as knowledgeCategories } from "../../data/navigationData";
import { getLanguageMeta } from "../Vocabulary/vocabularyMeta";

import "./index.css";

const SEARCH_DEBOUNCE_MS = 300;

function formatScore(score) {
  if (score == null || Number.isNaN(Number(score))) {
    return null;
  }

  return Number(score).toFixed(3);
}

function searchRequestKey(query, mode, reloadToken) {
  return `${query}\u0000${mode}\u0000${reloadToken}`;
}

function Home() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const mode = searchParams.get("mode") === "keyword" ? "keyword" : "bm25";

  const [draft, setDraft] = useState(query);
  const [isComposing, setIsComposing] = useState(false);
  const [searchState, setSearchState] = useState({
    key: null,
    results: [],
    total: 0,
    error: "",
  });
  const [reloadToken, setReloadToken] = useState(0);

  // 網址 query 被外部改變時（上一頁、重試等）同步回輸入框
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);

    if (draft.trim() !== query) {
      setDraft(query);
    }
  }

  const requestKey = searchRequestKey(query, mode, reloadToken);

  useEffect(() => {
    if (!query) return undefined;

    let cancelled = false;

    searchVocabulary({ q: query, mode, limit: 20 })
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
  }, [query, mode, requestKey]);

  const updateSearch = useCallback(
    (nextQuery, nextMode = mode, { replace = false } = {}) => {
      const keyword = nextQuery.trim();

      if (!keyword) {
        if (query) {
          setSearchParams({}, { replace });
        }
        return;
      }

      if (keyword === query && nextMode === mode) {
        return;
      }

      const next = new URLSearchParams();
      next.set("q", keyword);
      next.set("mode", nextMode);
      setSearchParams(next, { replace });
    },
    [mode, query, setSearchParams]
  );

  // 打字時延遲送出查詢；輸入法組字期間先不查，避免送出半成品拼音或假名
  useEffect(() => {
    const keyword = draft.trim();

    if (isComposing || keyword === query) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      updateSearch(keyword, mode, { replace: true });
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [draft, isComposing, mode, query, updateSearch]);

  function openResult(item) {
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
          搜尋英文、日文詞條與中文釋義。結果依相關度排在這一頁。
        </p>
      </section>

      <SearchBar
        value={draft}
        onChange={(value) => {
          setDraft(value);

          if (!value.trim() && !isComposing) {
            updateSearch("", mode, { replace: true });
          }
        }}
        onCompositionStart={() => setIsComposing(true)}
        onCompositionEnd={() => setIsComposing(false)}
        placeholder="搜尋英文、日文詞條或中文釋義"
        ariaLabel="搜尋詞條"
        onSubmit={(keyword) => {
          if (isComposing) return;
          updateSearch(keyword, mode);
        }}
      />

      {hasQuery && (
        <div className="home-search-tools">
          <div className="home-mode" role="group" aria-label="排序方式">
            <button
              type="button"
              className={mode === "keyword" ? "is-active" : ""}
              onClick={() => updateSearch(query, "keyword")}
            >
              關鍵字比對
            </button>
            <button
              type="button"
              className={mode === "bm25" ? "is-active" : ""}
              onClick={() => updateSearch(query, "bm25")}
            >
              BM25 相關度
            </button>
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
        <p className="home-search-state">沒有找到與「{query}」相關的詞條。</p>
      )}

      {hasQuery && !error && results.length > 0 && (
        <ul className="home-results">
          {results.map((item) => {
            const language = getLanguageMeta(item.language);
            const score = formatScore(item.score);

            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="home-result"
                  onClick={() => openResult(item)}
                >
                  <span className="home-result-main">
                    <span className="home-result-term">{item.term}</span>
                    <span className="home-result-language">{language.name}</span>
                  </span>

                  <span className="home-result-explanation">
                    {item.chineseExplanation}
                  </span>

                  {score && (
                    <span className="home-result-score">
                      <span className="home-result-score-label">
                        {mode === "keyword" ? "關鍵字" : "BM25"}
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
    </div>
  );
}

export default Home;
