package com.vocabnotes.service;

import com.vocabnotes.dto.SearchIndexStatus;
import com.vocabnotes.dto.SearchResponse;
import com.vocabnotes.dto.VocabularySearchResult;
import com.vocabnotes.entity.VocabularyEntry;
import com.vocabnotes.repository.VocabularyEntryRepository;
import com.vocabnotes.search.Bm25Scorer;
import com.vocabnotes.search.InvertedIndex;
import com.vocabnotes.search.SearchField;
import com.vocabnotes.search.TextTokenizer;
import com.vocabnotes.search.VocabularyDocument;

import jakarta.annotation.PostConstruct;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class VocabularySearchService {

    private static final String STUB_EXPLANATION = "（待補）";
    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final VocabularyEntryRepository vocabularyRepository;
    private final TextTokenizer tokenizer;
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
            TextTokenizer tokenizer) {

        this.vocabularyRepository = vocabularyRepository;
        this.tokenizer = tokenizer;
    }

    @PostConstruct
    public void buildOnStartup() {
        rebuild();
    }

    // 獨立交易：可在交易提交後的 afterCommit 回呼中安全地重讀資料庫
    @Transactional(readOnly = true, propagation = Propagation.REQUIRES_NEW)
    public synchronized SearchIndexStatus rebuild() {

        List<VocabularyDocument> documents = vocabularyRepository
                .findAll()
                .stream()
                .filter(entry -> !isStub(entry))
                .map(entry -> new VocabularyDocument(
                        entry.getId(),
                        entry.getLanguage(),
                        entry.getTerm(),
                        entry.getChineseExplanation()))
                .toList();

        InvertedIndex index = InvertedIndex.build(documents, tokenizer);
        LocalDateTime builtAt = LocalDateTime.now();

        snapshot.set(new IndexSnapshot(index, documents.size(), builtAt));

        return new SearchIndexStatus(documents.size(), builtAt);
    }

    public SearchResponse search(
            String query,
            String language,
            Integer limit,
            String mode) {

        String normalizedQuery = query == null ? "" : query.trim();
        String normalizedMode = normalizeMode(mode);
        String normalizedLanguage = normalizeLanguage(language);
        int maxResults = normalizeLimit(limit);

        if (normalizedQuery.isEmpty()) {
            return new SearchResponse(
                    normalizedQuery,
                    normalizedMode,
                    0,
                    List.of());
        }

        InvertedIndex index = snapshot.get().index();

        List<VocabularySearchResult> matched = "keyword".equals(normalizedMode)
                ? keywordSearch(index, normalizedQuery, normalizedLanguage)
                : bm25Search(index, normalizedQuery, normalizedLanguage);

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

    // 關鍵字基線：不分詞，直接比對詞條與中文釋義是否包含查詢字串
    private List<VocabularySearchResult> keywordSearch(
            InvertedIndex index,
            String query,
            String language) {

        String needle = query.toLowerCase(Locale.ROOT);

        return index.documents()
                .stream()
                .filter(document -> language == null
                        || language.equals(document.language()))
                .filter(document ->
                        containsIgnoreCase(document.term(), needle)
                                || containsIgnoreCase(
                                        document.chineseExplanation(),
                                        needle))
                .sorted(Comparator.comparingLong(VocabularyDocument::id))
                .map(document -> new VocabularySearchResult(
                        document.id(),
                        document.term(),
                        document.language(),
                        document.chineseExplanation(),
                        null))
                .toList();
    }

    private List<VocabularySearchResult> bm25Search(
            InvertedIndex index,
            String query,
            String language) {

        Map<SearchField, List<String>> queryTokens =
                new EnumMap<>(SearchField.class);

        queryTokens.put(SearchField.TERM_EN, tokenizer.tokenizeEnglish(query));
        queryTokens.put(SearchField.TERM_JA, tokenizer.tokenizeJapanese(query));
        queryTokens.put(
                SearchField.EXPLANATION,
                tokenizer.tokenizeChinese(query));

        List<Bm25Scorer.ScoredDocument> scored =
                Bm25Scorer.score(index, queryTokens);
        List<VocabularySearchResult> results = new ArrayList<>();

        for (Bm25Scorer.ScoredDocument hit : scored) {
            VocabularyDocument document = index.document(hit.id());

            if (document == null) {
                continue;
            }

            if (language != null && !language.equals(document.language())) {
                continue;
            }

            results.add(new VocabularySearchResult(
                    document.id(),
                    document.term(),
                    document.language(),
                    document.chineseExplanation(),
                    hit.score()));
        }

        return results;
    }

    private boolean containsIgnoreCase(String text, String lowerNeedle) {
        return text != null
                && text.toLowerCase(Locale.ROOT).contains(lowerNeedle);
    }

    private boolean isStub(VocabularyEntry entry) {
        return entry.getChineseExplanation() != null
                && STUB_EXPLANATION.equals(
                        entry.getChineseExplanation().trim());
    }

    private String normalizeMode(String mode) {

        if (mode == null || mode.isBlank()) {
            return "bm25";
        }

        String normalized = mode.trim().toLowerCase(Locale.ROOT);

        if (!"bm25".equals(normalized) && !"keyword".equals(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "搜尋模式必須是 bm25 或 keyword");
        }

        return normalized;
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
