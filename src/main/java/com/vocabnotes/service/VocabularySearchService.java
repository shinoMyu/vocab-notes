package com.vocabnotes.service;

import com.vocabnotes.dto.SearchIndexStatus;
import com.vocabnotes.dto.SearchResponse;
import com.vocabnotes.dto.VocabularySearchResult;
import com.vocabnotes.entity.VocabularyEntry;
import com.vocabnotes.repository.VocabularyEntryRepository;
import com.vocabnotes.search.Bm25Scorer;
import com.vocabnotes.search.InvertedIndex;
import com.vocabnotes.search.SearchField;
import com.vocabnotes.search.StubExplanation;
import com.vocabnotes.search.TextTokenizer;
import com.vocabnotes.search.VocabularyDocument;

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
 * 詞條全文檢索。啟動時與詞條異動後維護倒排索引：新增、修改、刪除
 * 只增量更新受影響的詞條，批次匯入才整批重建；提供 BM25 相關度
 * 與關鍵字比對兩種模式，作為後續檢索實驗的兩個對照組；
 * 索引範圍目前為英文／日文詞條與中文釋義，不含「（待補）」的關聯佔位詞條。
 */
@Service
public class VocabularySearchService {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    // 「令人」會被中文分詞器拆成「令」「人」，單字查「人」時要排除這種非指人的用法
    private static final String REN = "人";
    private static final String NON_PERSON_REN_COMPOUND = "令人";

    private final VocabularyEntryRepository vocabularyRepository;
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
            TextTokenizer tokenizer,
            PlatformTransactionManager transactionManager) {

        this.vocabularyRepository = vocabularyRepository;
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

        List<VocabularyDocument> documents = readTransaction.execute(status ->
                vocabularyRepository.findAll()
                        .stream()
                        .filter(entry -> !StubExplanation.isStub(
                                entry.getChineseExplanation()))
                        .map(this::toDocument)
                        .toList());

        InvertedIndex index = InvertedIndex.build(documents, tokenizer);
        LocalDateTime builtAt = LocalDateTime.now();

        snapshot.set(new IndexSnapshot(index, documents.size(), builtAt));

        return new SearchIndexStatus(documents.size(), builtAt);
    }

    // 單筆新增或修改：只對這筆詞條重新分詞並套用到現有索引
    public synchronized void updateEntry(Long entryId) {

        VocabularyDocument document = readTransaction.execute(status ->
                vocabularyRepository.findById(entryId)
                        .filter(entry -> !StubExplanation.isStub(
                                entry.getChineseExplanation()))
                        .map(this::toDocument)
                        .orElse(null));

        Map<Long, VocabularyDocument> changes = new LinkedHashMap<>();
        changes.put(entryId, document);

        applyChanges(changes);
    }

    // 單筆刪除：從現有索引移除這筆詞條的貼文
    public synchronized void removeEntry(Long entryId) {

        if (snapshot.get().index().document(entryId) == null) {
            return;
        }

        Map<Long, VocabularyDocument> changes = new LinkedHashMap<>();
        changes.put(entryId, null);

        applyChanges(changes);
    }

    private void applyChanges(Map<Long, VocabularyDocument> changes) {

        InvertedIndex updated = snapshot.get().index()
                .applyChanges(changes, tokenizer);

        snapshot.set(new IndexSnapshot(
                updated,
                updated.documents().size(),
                LocalDateTime.now()));
    }

    private VocabularyDocument toDocument(VocabularyEntry entry) {

        return new VocabularyDocument(
                entry.getId(),
                entry.getLanguage(),
                entry.getTerm(),
                entry.getChineseExplanation());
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
                        document.lowerTerm().contains(needle)
                                || document.lowerExplanation().contains(needle))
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
        boolean isSingleRenQuery = REN.equals(query);

        for (Bm25Scorer.ScoredDocument hit : scored) {
            VocabularyDocument document = index.document(hit.id());

            if (document == null) {
                continue;
            }

            if (language != null && !language.equals(document.language())) {
                continue;
            }

            if (isSingleRenQuery && !matchesSingleRenQuery(document)) {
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

    private boolean matchesSingleRenQuery(VocabularyDocument document) {
        if (document.term().contains(REN)) {
            return true;
        }

        String explanation = document.chineseExplanation() == null
                ? ""
                : document.chineseExplanation()
                        .replace(NON_PERSON_REN_COMPOUND, "");

        return explanation.contains(REN);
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
