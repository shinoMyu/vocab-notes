package com.vocabnotes.search;

import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 自實作的記憶體內倒排索引，結構參考 Manning et al. (2008) [12] 第 1 章。
 * 以 MySQL 為唯一資料源，重建時整批載入詞條並重新分詞；
 * 不依賴 Lucene 的 IndexWriter／Searcher。
 */
public final class InvertedIndex {

    // field -> term -> (docId -> tf)
    private final Map<SearchField, Map<String, Map<Long, Integer>>> postings;
    // field -> (docId -> 該欄位 token 數)
    private final Map<SearchField, Map<Long, Integer>> fieldLengths;
    private final Map<SearchField, Double> avgFieldLengths;
    private final Map<SearchField, Integer> fieldDocCounts;
    private final Map<Long, SearchDocument> documents;
    private final Map<Long, DocumentTerms> documentTerms;

    public record DocumentTerms(
            Set<String> chineseBigrams,
            Set<Integer> hanCharacters) {
    }

    private static final DocumentTerms EMPTY_TERMS =
            new DocumentTerms(Set.of(), Set.of());

    private InvertedIndex(
            Map<Long, SearchDocument> documents,
            Map<SearchField, Map<String, Map<Long, Integer>>> postings,
            Map<SearchField, Map<Long, Integer>> fieldLengths,
            Map<SearchField, Double> avgFieldLengths,
            Map<SearchField, Integer> fieldDocCounts,
            Map<Long, DocumentTerms> documentTerms) {

        this.documents = documents;
        this.postings = postings;
        this.fieldLengths = fieldLengths;
        this.avgFieldLengths = avgFieldLengths;
        this.fieldDocCounts = fieldDocCounts;
        this.documentTerms = documentTerms;
    }

    public static InvertedIndex empty() {
        Map<SearchField, Map<String, Map<Long, Integer>>> postings =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Map<Long, Integer>> fieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Double> avgFieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Integer> fieldDocCounts =
                new EnumMap<>(SearchField.class);

        for (SearchField field : SearchField.values()) {
            postings.put(field, Map.of());
            fieldLengths.put(field, Map.of());
            avgFieldLengths.put(field, 0.0);
            fieldDocCounts.put(field, 0);
        }

        return new InvertedIndex(
                Map.of(),
                Collections.unmodifiableMap(postings),
                Collections.unmodifiableMap(fieldLengths),
                Collections.unmodifiableMap(avgFieldLengths),
                Collections.unmodifiableMap(fieldDocCounts),
                Map.of()
        );
    }

    public static InvertedIndex build(
            List<SearchDocument> documents,
            TextTokenizer tokenizer) {

        Map<Long, SearchDocument> documentMap = new LinkedHashMap<>();
        Map<SearchField, Map<String, Map<Long, Integer>>> postings =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Map<Long, Integer>> fieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Long> totalLengths = new EnumMap<>(SearchField.class);
        Map<SearchField, Integer> fieldDocCounts =
                new EnumMap<>(SearchField.class);
        Map<Long, DocumentTerms> documentTerms = new HashMap<>();

        for (SearchField field : SearchField.values()) {
            postings.put(field, new HashMap<>());
            fieldLengths.put(field, new HashMap<>());
            totalLengths.put(field, 0L);
            fieldDocCounts.put(field, 0);
        }

        for (SearchDocument document : documents) {
            documentMap.put(document.key(), document);
            documentTerms.put(
                    document.key(), analyzeDocument(document, tokenizer));

            for (SearchField field : SearchField.values()) {
                List<String> tokens = tokensForField(tokenizer, field, document);

                if (tokens.isEmpty()) {
                    continue;
                }

                fieldLengths.get(field).put(document.key(), tokens.size());
                totalLengths.merge(field, (long) tokens.size(), Long::sum);
                fieldDocCounts.merge(field, 1, Integer::sum);

                Map<String, Integer> termFrequencies = new HashMap<>();

                for (String token : tokens) {
                    termFrequencies.merge(token, 1, Integer::sum);
                }

                Map<String, Map<Long, Integer>> fieldPostings =
                        postings.get(field);

                for (Map.Entry<String, Integer> entry :
                        termFrequencies.entrySet()) {

                    fieldPostings
                            .computeIfAbsent(entry.getKey(), key -> new HashMap<>())
                            .put(document.key(), entry.getValue());
                }
            }
        }

        Map<SearchField, Double> avgFieldLengths =
                new EnumMap<>(SearchField.class);

        for (SearchField field : SearchField.values()) {
            int docCount = fieldDocCounts.get(field);
            avgFieldLengths.put(
                    field,
                    docCount == 0
                            ? 0.0
                            : (double) totalLengths.get(field) / docCount
            );
        }

        return new InvertedIndex(
                Collections.unmodifiableMap(documentMap),
                Collections.unmodifiableMap(postings),
                Collections.unmodifiableMap(fieldLengths),
                Collections.unmodifiableMap(avgFieldLengths),
                Collections.unmodifiableMap(fieldDocCounts),
                Collections.unmodifiableMap(documentTerms)
        );
    }

    /**
     * 只更新有異動的文件：保留其他文件的倒排資料，
     * 僅對新舊文件重新分詞並調整受影響的貼文清單與欄位長度。
     */
    public InvertedIndex applyChanges(
            Map<Long, SearchDocument> replacements,
            TextTokenizer tokenizer) {

        if (replacements.isEmpty()) {
            return this;
        }

        Map<Long, SearchDocument> updatedDocuments =
                new LinkedHashMap<>(documents);
        Map<Long, DocumentTerms> updatedTerms =
                new HashMap<>(documentTerms);

        for (Map.Entry<Long, SearchDocument> change :
                replacements.entrySet()) {
            if (change.getValue() == null) {
                updatedDocuments.remove(change.getKey());
                updatedTerms.remove(change.getKey());
            } else {
                updatedDocuments.put(change.getKey(), change.getValue());
                updatedTerms.put(
                        change.getKey(),
                        analyzeDocument(change.getValue(), tokenizer));
            }
        }

        Map<SearchField, Map<String, Map<Long, Integer>>> updatedPostings =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Map<Long, Integer>> updatedFieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Double> updatedAvgFieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Integer> updatedFieldDocCounts =
                new EnumMap<>(SearchField.class);

        for (SearchField field : SearchField.values()) {
            Map<String, Map<Long, Integer>> fieldPostings =
                    new HashMap<>(postings.get(field));
            Map<Long, Integer> lengths = new HashMap<>(fieldLengths.get(field));

            for (Map.Entry<Long, SearchDocument> change :
                    replacements.entrySet()) {
                Long documentId = change.getKey();
                SearchDocument oldDocument = documents.get(documentId);
                SearchDocument newDocument = change.getValue();

                if (oldDocument != null) {
                    removeDocument(
                            field,
                            documentId,
                            oldDocument,
                            tokenizer,
                            fieldPostings,
                            lengths);
                }

                if (newDocument != null) {
                    addDocument(
                            field,
                            documentId,
                            newDocument,
                            tokenizer,
                            fieldPostings,
                            lengths);
                }
            }

            long totalLength = 0;

            for (Integer length : lengths.values()) {
                totalLength += length;
            }

            int docCount = lengths.size();

            updatedPostings.put(
                    field, Collections.unmodifiableMap(fieldPostings));
            updatedFieldLengths.put(
                    field, Collections.unmodifiableMap(lengths));
            updatedAvgFieldLengths.put(
                    field,
                    docCount == 0 ? 0.0 : (double) totalLength / docCount);
            updatedFieldDocCounts.put(field, docCount);
        }

        return new InvertedIndex(
                Collections.unmodifiableMap(updatedDocuments),
                Collections.unmodifiableMap(updatedPostings),
                Collections.unmodifiableMap(updatedFieldLengths),
                Collections.unmodifiableMap(updatedAvgFieldLengths),
                Collections.unmodifiableMap(updatedFieldDocCounts),
                Collections.unmodifiableMap(updatedTerms)
        );
    }

    private static void removeDocument(
            SearchField field,
            Long documentId,
            SearchDocument document,
            TextTokenizer tokenizer,
            Map<String, Map<Long, Integer>> fieldPostings,
            Map<Long, Integer> lengths) {

        List<String> tokens = tokensForField(tokenizer, field, document);

        if (tokens.isEmpty()) {
            return;
        }

        lengths.remove(documentId);

        Set<String> uniqueTerms = new HashSet<>(tokens);

        for (String term : uniqueTerms) {
            Map<Long, Integer> termPostings = fieldPostings.get(term);

            if (termPostings == null || !termPostings.containsKey(documentId)) {
                continue;
            }

            Map<Long, Integer> updated = new HashMap<>(termPostings);
            updated.remove(documentId);

            if (updated.isEmpty()) {
                fieldPostings.remove(term);
            } else {
                fieldPostings.put(term, updated);
            }
        }
    }

    private static void addDocument(
            SearchField field,
            Long documentId,
            SearchDocument document,
            TextTokenizer tokenizer,
            Map<String, Map<Long, Integer>> fieldPostings,
            Map<Long, Integer> lengths) {

        List<String> tokens = tokensForField(tokenizer, field, document);

        if (tokens.isEmpty()) {
            return;
        }

        lengths.put(documentId, tokens.size());

        Map<String, Integer> termFrequencies = new HashMap<>();

        for (String token : tokens) {
            termFrequencies.merge(token, 1, Integer::sum);
        }

        for (Map.Entry<String, Integer> entry : termFrequencies.entrySet()) {
            Map<Long, Integer> existing = fieldPostings.get(entry.getKey());
            Map<Long, Integer> updated = existing == null
                    ? new HashMap<>()
                    : new HashMap<>(existing);

            updated.put(documentId, entry.getValue());
            fieldPostings.put(entry.getKey(), updated);
        }
    }

    private static List<String> tokensForField(
            TextTokenizer tokenizer,
            SearchField field,
            SearchDocument document) {

        return switch (field) {
            case TERM_EN -> document.isVocabulary()
                    && "en".equals(document.language())
                    ? tokenizer.tokenizeEnglish(document.title())
                    : List.of();
            case TERM_JA -> document.isVocabulary()
                    && "ja".equals(document.language())
                    ? tokenizer.tokenizeJapanese(document.title())
                    : List.of();
            case EXPLANATION -> document.isVocabulary()
                    ? tokenizer.tokenizeChinese(document.body())
                    : List.of();
            case NOTE_TITLE -> document.isNote()
                    ? tokenizeNoteText(tokenizer, document, document.title())
                    : List.of();
            case NOTE_CONTENT -> document.isNote()
                    ? tokenizeNoteText(tokenizer, document, document.body())
                    : List.of();
        };
    }

    private static List<String> tokenizeNoteText(
            TextTokenizer tokenizer,
            SearchDocument document,
            String text) {

        return "ja".equals(document.language())
                ? tokenizer.tokenizeJapanese(text)
                : tokenizer.tokenizeChinese(text);
    }

    private static DocumentTerms analyzeDocument(
            SearchDocument document,
            TextTokenizer tokenizer) {

        String text = document.title() + "\n" + document.body();
        Set<String> bigrams = new HashSet<>(
                tokenizer.tokenizeChineseBigrams(text));
        Set<Integer> hanCharacters = new HashSet<>();

        text.codePoints()
                .filter(codePoint ->
                        Character.UnicodeScript.of(codePoint)
                                == Character.UnicodeScript.HAN)
                .forEach(hanCharacters::add);

        return new DocumentTerms(
                Collections.unmodifiableSet(bigrams),
                Collections.unmodifiableSet(hanCharacters));
    }

    public DocumentTerms documentTerms(long documentId) {
        return documentTerms.getOrDefault(documentId, EMPTY_TERMS);
    }

    public Collection<SearchDocument> documents() {
        return documents.values();
    }

    public SearchDocument document(long id) {
        return documents.get(id);
    }

    public Map<Long, Integer> postings(SearchField field, String term) {
        return postings.get(field).getOrDefault(term, Map.of());
    }

    public Map<String, Map<Long, Integer>> postingsForField(SearchField field) {
        return postings.get(field);
    }

    public int docCount(SearchField field) {
        return fieldDocCounts.get(field);
    }

    public int docLength(SearchField field, long documentId) {
        return fieldLengths.get(field).getOrDefault(documentId, 0);
    }

    public double avgFieldLength(SearchField field) {
        return avgFieldLengths.get(field);
    }
}
