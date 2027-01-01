package com.vocabnotes.service;

import com.vocabnotes.constant.NoteCategories;
import com.vocabnotes.dto.SearchIndexStatus;
import com.vocabnotes.dto.SearchResponse;
import com.vocabnotes.dto.VocabularySearchResult;
import com.vocabnotes.entity.KnowledgeNote;
import com.vocabnotes.entity.VocabularyEntry;
import com.vocabnotes.repository.KnowledgeNoteRepository;
import com.vocabnotes.repository.VocabularyEntryRepository;
import com.vocabnotes.search.Bm25Scorer;
import com.vocabnotes.search.HtmlTextExtractor;
import com.vocabnotes.search.HybridRanker;
import com.vocabnotes.search.InvertedIndex;
import com.vocabnotes.search.RelevanceGate;
import com.vocabnotes.search.SearchDocument;
import com.vocabnotes.search.SearchField;
import com.vocabnotes.search.StubExplanation;
import com.vocabnotes.search.TextTokenizer;
import com.vocabnotes.search.TfidfCosineScorer;

import jakarta.annotation.PostConstruct;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * 全文檢索。啟動時與資料異動後維護倒排索引：詞條與知識筆記共用同一份索引，
 * 但欄位分開計分（詞條用 term_en／term_ja／explanation，筆記用
 * note_title／note_content），因此筆記不會改變詞條的 BM25 統計量。
 * 支援 BM25 相關度與關鍵字比對兩種模式；索引不含「（待補）」的關聯佔位詞條。
 */
@Service
public class VocabularySearchService {

    // 與前端 Home/index.jsx 的搜尋 limit、evaluation/run-eval.mjs 的預設 limit 互為對照
    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;
    private static final int EXCERPT_LENGTH = 140;
    // 與 evaluation/run-eval.mjs 的 --alpha 預設、論文 4.6 節方案互為對照
    private static final double DEFAULT_HYBRID_ALPHA = 0.7;
    private static final double HYBRID_COSINE_MIN_SCORE = 0.01;

    // 「令人」會被中文分詞器拆成「令」「人」，單字查「人」時要排除這種非指人的用法
    private static final String REN = "人";
    private static final String NON_PERSON_REN_COMPOUND = "令人";

    private final VocabularyEntryRepository vocabularyRepository;
    private final KnowledgeNoteRepository noteRepository;
    private final TextTokenizer tokenizer;
    private final TransactionTemplate readTransaction;
    private final AtomicReference<IndexSnapshot> snapshot =
            new AtomicReference<>(
                    new IndexSnapshot(InvertedIndex.empty(), 0, null));

    private record IndexSnapshot(
            InvertedIndex index,
            int indexedCount,
            LocalDateTime builtAt) {
    }

    public VocabularySearchService(
            VocabularyEntryRepository vocabularyRepository,
            KnowledgeNoteRepository noteRepository,
            TextTokenizer tokenizer,
            PlatformTransactionManager transactionManager) {

        this.vocabularyRepository = vocabularyRepository;
        this.noteRepository = noteRepository;
        this.tokenizer = tokenizer;
        this.readTransaction = new TransactionTemplate(transactionManager);
        this.readTransaction.setPropagationBehavior(
                TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.readTransaction.setReadOnly(true);
    }

    @PostConstruct
    public void buildOnStartup() {
        rebuild();
    }

    // 獨立交易：可在交易提交後的 afterCommit 回呼中安全地重讀資料庫
    public synchronized SearchIndexStatus rebuild() {

        List<SearchDocument> documents = readTransaction.execute(status -> {
            List<SearchDocument> loaded = new ArrayList<>();

            vocabularyRepository.findAll()
                    .stream()
                    .filter(entry -> !StubExplanation.isStub(
                            entry.getChineseExplanation()))
                    .map(this::toVocabularyDocument)
                    .forEach(loaded::add);

            noteRepository.findAll()
                    .stream()
                    .map(this::toNoteDocument)
                    .forEach(loaded::add);

            return loaded;
        });

        InvertedIndex index = InvertedIndex.build(documents, tokenizer);
        LocalDateTime builtAt = LocalDateTime.now();

        snapshot.set(new IndexSnapshot(index, documents.size(), builtAt));

        return new SearchIndexStatus(documents.size(), builtAt);
    }

    // 單筆新增或修改：只對這筆詞條重新分詞並套用到現有索引
    public synchronized void updateEntry(Long entryId) {

        SearchDocument document = readTransaction.execute(status ->
                vocabularyRepository.findById(entryId)
                        .filter(entry -> !StubExplanation.isStub(
                                entry.getChineseExplanation()))
                        .map(this::toVocabularyDocument)
                        .orElse(null));

        updateSingle(SearchDocument.vocabularyKey(entryId), document);
    }

    // 單筆刪除：從現有索引移除這筆詞條的貼文
    public synchronized void removeEntry(Long entryId) {
        removeSingle(SearchDocument.vocabularyKey(entryId));
    }

    // 單筆筆記新增或修改：重新抽取純文字並更新索引
    public synchronized void updateNote(Long noteId) {

        SearchDocument document = readTransaction.execute(status ->
                noteRepository.findById(noteId)
                        .map(this::toNoteDocument)
                        .orElse(null));

        updateSingle(SearchDocument.noteKey(noteId), document);
    }

    // 單筆筆記刪除：從現有索引移除
    public synchronized void removeNote(Long noteId) {
        removeSingle(SearchDocument.noteKey(noteId));
    }

    private void updateSingle(long key, SearchDocument document) {

        Map<Long, SearchDocument> changes = new LinkedHashMap<>();
        changes.put(key, document);

        applyChanges(changes);
    }

    private void removeSingle(long key) {

        if (snapshot.get().index().document(key) == null) {
            return;
        }

        updateSingle(key, null);
    }

    private void applyChanges(Map<Long, SearchDocument> changes) {

        InvertedIndex updated = snapshot.get().index()
                .applyChanges(changes, tokenizer);

        snapshot.set(new IndexSnapshot(
                updated,
                updated.documents().size(),
                LocalDateTime.now()));
    }

    private SearchDocument toVocabularyDocument(VocabularyEntry entry) {

        return SearchDocument.vocabulary(
                entry.getId(),
                entry.getLanguage(),
                entry.getTerm(),
                entry.getChineseExplanation());
    }

    private SearchDocument toNoteDocument(KnowledgeNote note) {

        return SearchDocument.note(
                note.getId(),
                note.getNoteType(),
                note.getLanguage(),
                note.getTitle(),
                HtmlTextExtractor.toPlainText(note.getContent()));
    }

    public SearchResponse search(
            String query,
            String language,
            Integer limit,
            String mode,
            String source,
            String noteType,
            Double alpha) {

        String normalizedQuery = query == null ? "" : query.trim();
        String normalizedMode = normalizeMode(mode);
        String normalizedLanguage = normalizeLanguage(language);
        String normalizedSource = normalizeSource(source);
        String normalizedNoteType = normalizeNoteType(noteType);
        int maxResults = normalizeLimit(limit);
        double hybridAlpha = "hybrid".equals(normalizedMode)
                ? normalizeAlpha(alpha)
                : DEFAULT_HYBRID_ALPHA;

        if (normalizedQuery.isEmpty()) {
            return new SearchResponse(
                    normalizedQuery,
                    normalizedMode,
                    0,
                    List.of());
        }

        InvertedIndex index = snapshot.get().index();

        List<VocabularySearchResult> matched = switch (normalizedMode) {
            case "keyword" -> keywordSearch(
                    index, normalizedQuery, normalizedLanguage,
                    normalizedSource, normalizedNoteType);
            case "hybrid" -> hybridSearch(
                    index, normalizedQuery, normalizedLanguage,
                    normalizedSource, normalizedNoteType, hybridAlpha);
            default -> bm25Search(
                    index, normalizedQuery, normalizedLanguage,
                    normalizedSource, normalizedNoteType);
        };

        int total = matched.size();

        if (matched.size() > maxResults) {
            matched = matched.subList(0, maxResults);
        }

        return new SearchResponse(
                normalizedQuery,
                normalizedMode,
                total,
                matched);
    }

    // 關鍵字基線：不分詞，直接比對詞條與中文釋義（筆記則比對標題與純文字內容）
    private List<VocabularySearchResult> keywordSearch(
            InvertedIndex index,
            String query,
            String language,
            String source,
            String noteType) {

        String needle = query.toLowerCase(Locale.ROOT);

        return index.documents()
                .stream()
                .filter(document -> matchesFilters(
                        document, language, source, noteType))
                .filter(document ->
                        document.lowerTitle().contains(needle)
                                || document.lowerBody().contains(needle))
                .sorted(Comparator
                        .comparingInt((SearchDocument document) ->
                                document.isNote() ? 1 : 0)
                        .thenComparingLong(SearchDocument::sourceId))
                .map(document -> toResult(document, null))
                .toList();
    }

    private List<VocabularySearchResult> bm25Search(
            InvertedIndex index,
            String query,
            String language,
            String source,
            String noteType) {

        return scoreBm25(index, query, language, source, noteType)
                .stream()
                .map(hit -> toResult(index.document(hit.id()), hit.score()))
                .toList();
    }

    private Map<SearchField, List<String>> buildQueryTokens(String query) {

        List<String> chineseQueryTokens = tokenizer.tokenizeChinese(query);
        List<String> japaneseQueryTokens = tokenizer.tokenizeJapanese(query);
        List<String> noteQueryTokens =
                new ArrayList<>(chineseQueryTokens);
        noteQueryTokens.addAll(japaneseQueryTokens);

        Map<SearchField, List<String>> queryTokens =
                new EnumMap<>(SearchField.class);

        queryTokens.put(SearchField.TERM_EN, tokenizer.tokenizeEnglish(query));
        queryTokens.put(SearchField.TERM_JA, japaneseQueryTokens);
        queryTokens.put(SearchField.EXPLANATION, chineseQueryTokens);
        queryTokens.put(SearchField.NOTE_TITLE, noteQueryTokens);
        queryTokens.put(SearchField.NOTE_CONTENT, noteQueryTokens);
        return queryTokens;
    }

    private List<Bm25Scorer.ScoredDocument> scoreBm25(
            InvertedIndex index,
            String query,
            String language,
            String source,
            String noteType) {

        Map<SearchField, List<String>> queryTokens =
                buildQueryTokens(query);

        RelevanceGate.QueryContext relevanceQuery =
                RelevanceGate.QueryContext.from(index, query, tokenizer);

        List<Bm25Scorer.ScoredDocument> filtered = new ArrayList<>();
        boolean isSingleRenQuery = REN.equals(query);

        for (Bm25Scorer.ScoredDocument hit :
                Bm25Scorer.score(index, queryTokens)) {

            SearchDocument document = index.document(hit.id());

            if (document == null) {
                continue;
            }

            if (!matchesFilters(document, language, source, noteType)) {
                continue;
            }

            if (isSingleRenQuery && !matchesSingleRenQuery(document)) {
                continue;
            }

            if (!RelevanceGate.passes(
                    index, document, queryTokens, relevanceQuery)) {
                continue;
            }

            filtered.add(hit);
        }

        return filtered;
    }

    // 混合排序：BM25 得分與查詢對中文釋義的 TF-IDF 餘弦得分各自 min-max 歸一化後，
    // 以 alpha 加權融合；候選為兩路命中集合的聯集。
    private List<VocabularySearchResult> hybridSearch(
            InvertedIndex index,
            String query,
            String language,
            String source,
            String noteType,
            double alpha) {

        Map<Long, Double> bm25Scores = new LinkedHashMap<>();
        for (Bm25Scorer.ScoredDocument hit :
                scoreBm25(index, query, language, source, noteType)) {
            bm25Scores.put(hit.id(), hit.score());
        }

        Map<Long, Double> cosineScores = new LinkedHashMap<>();
        Map<Long, Double> allCosineScores = TfidfCosineScorer.score(
                index, tokenizer.tokenizeChineseBigrams(query));
        Map<SearchField, List<String>> queryTokens =
                buildQueryTokens(query);
        RelevanceGate.QueryContext relevanceQuery =
                RelevanceGate.QueryContext.from(index, query, tokenizer);

        for (Map.Entry<Long, Double> entry : allCosineScores.entrySet()) {
            if (entry.getValue() < HYBRID_COSINE_MIN_SCORE) {
                continue;
            }

            SearchDocument document = index.document(entry.getKey());

            if (document == null || !document.isVocabulary()) {
                continue;
            }

            if (!matchesFilters(document, language, source, noteType)) {
                continue;
            }

            if (!RelevanceGate.passes(
                    index, document, queryTokens, relevanceQuery)) {
                continue;
            }

            cosineScores.put(entry.getKey(), entry.getValue());
        }

        List<VocabularySearchResult> results = new ArrayList<>();

        for (HybridRanker.HybridScore hit :
                HybridRanker.rank(bm25Scores, cosineScores, alpha)) {

            SearchDocument document = index.document(hit.key());

            if (document == null) {
                continue;
            }

            results.add(toHybridResult(document, hit));
        }

        return results;
    }

    private boolean matchesFilters(
            SearchDocument document,
            String language,
            String source,
            String noteType) {

        if (source != null && !source.equals(document.source())) {
            return false;
        }

        if (noteType != null && !noteType.equals(document.noteType())) {
            return false;
        }

        return language == null || language.equals(document.language());
    }

    private VocabularySearchResult toResult(
            SearchDocument document,
            Double score) {

        String explanation = document.isNote()
                ? excerpt(document.body())
                : document.body();

        return new VocabularySearchResult(
                document.sourceId(),
                document.source(),
                document.title(),
                document.language(),
                explanation,
                score,
                document.noteType());
    }

    private VocabularySearchResult toHybridResult(
            SearchDocument document,
            HybridRanker.HybridScore hit) {

        String explanation = document.isNote()
                ? excerpt(document.body())
                : document.body();

        return new VocabularySearchResult(
                document.sourceId(),
                document.source(),
                document.title(),
                document.language(),
                explanation,
                hit.hybridScore(),
                hit.bm25Score(),
                hit.cosineScore(),
                hit.hybridScore(),
                document.noteType());
    }

    private String excerpt(String body) {

        if (body == null || body.isEmpty()) {
            return "";
        }

        int length = body.codePointCount(0, body.length());

        if (length <= EXCERPT_LENGTH) {
            return body;
        }

        int endIndex = body.offsetByCodePoints(0, EXCERPT_LENGTH);
        return body.substring(0, endIndex) + "…";
    }

    private boolean matchesSingleRenQuery(SearchDocument document) {

        if (document.title().contains(REN)) {
            return true;
        }

        String body = document.body() == null
                ? ""
                : document.body().replace(NON_PERSON_REN_COMPOUND, "");

        return body.contains(REN);
    }

    private String normalizeMode(String mode) {

        if (mode == null || mode.isBlank()) {
            return "bm25";
        }

        String normalized = mode.trim().toLowerCase(Locale.ROOT);

        if (!"bm25".equals(normalized)
                && !"keyword".equals(normalized)
                && !"hybrid".equals(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "搜尋模式必須是 bm25、keyword 或 hybrid");
        }

        return normalized;
    }

    private double normalizeAlpha(Double alpha) {

        if (alpha == null) {
            return DEFAULT_HYBRID_ALPHA;
        }

        if (Double.isNaN(alpha) || alpha < 0.0 || alpha > 1.0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "alpha 必須介於 0 與 1 之間");
        }

        return alpha;
    }

    private String normalizeLanguage(String language) {

        if (language == null || language.isBlank()) {
            return null;
        }

        String normalized = language.trim().toLowerCase(Locale.ROOT);

        if (!"en".equals(normalized) && !"ja".equals(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "語言必須是 en 或 ja");
        }

        return normalized;
    }

    private String normalizeSource(String source) {

        if (source == null || source.isBlank()) {
            return null;
        }

        String normalized = source.trim().toLowerCase(Locale.ROOT);

        if ("all".equals(normalized)) {
            return null;
        }

        if (!SearchDocument.SOURCE_VOCABULARY.equals(normalized)
                && !SearchDocument.SOURCE_NOTE.equals(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "來源必須是 vocabulary 或 note");
        }

        return normalized;
    }

    private String normalizeNoteType(String noteType) {

        if (noteType == null || noteType.isBlank()) {
            return null;
        }

        String normalized = noteType.trim().toUpperCase(Locale.ROOT);

        if (!NoteCategories.NOTE_TYPES.contains(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "筆記型別必須是 GRAMMAR、PROGRAMMING 或 GENERAL");
        }

        return normalized;
    }

    private int normalizeLimit(Integer limit) {

        if (limit == null) {
            return DEFAULT_LIMIT;
        }

        if (limit < 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "limit 必須大於 0");
        }

        return Math.min(limit, MAX_LIMIT);
    }
}
