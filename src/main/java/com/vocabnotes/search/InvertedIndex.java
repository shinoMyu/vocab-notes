package com.vocabnotes.search;

import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class InvertedIndex {

    // field -> term -> (docId -> tf)
    private final Map<SearchField, Map<String, Map<Long, Integer>>> postings;
    // field -> (docId -> 該欄位 token 數)
    private final Map<SearchField, Map<Long, Integer>> fieldLengths;
    private final Map<SearchField, Double> avgFieldLengths;
    private final Map<SearchField, Integer> fieldDocCounts;
    private final Map<Long, VocabularyDocument> documents;

    private InvertedIndex(
            Map<Long, VocabularyDocument> documents,
            Map<SearchField, Map<String, Map<Long, Integer>>> postings,
            Map<SearchField, Map<Long, Integer>> fieldLengths,
            Map<SearchField, Double> avgFieldLengths,
            Map<SearchField, Integer> fieldDocCounts) {

        this.documents = documents;
        this.postings = postings;
        this.fieldLengths = fieldLengths;
        this.avgFieldLengths = avgFieldLengths;
        this.fieldDocCounts = fieldDocCounts;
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
                Collections.unmodifiableMap(fieldDocCounts)
        );
    }

    public static InvertedIndex build(
            List<VocabularyDocument> documents,
            TextTokenizer tokenizer) {

        Map<Long, VocabularyDocument> documentMap = new LinkedHashMap<>();
        Map<SearchField, Map<String, Map<Long, Integer>>> postings =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Map<Long, Integer>> fieldLengths =
                new EnumMap<>(SearchField.class);
        Map<SearchField, Long> totalLengths = new EnumMap<>(SearchField.class);
        Map<SearchField, Integer> fieldDocCounts =
                new EnumMap<>(SearchField.class);

        for (SearchField field : SearchField.values()) {
            postings.put(field, new HashMap<>());
            fieldLengths.put(field, new HashMap<>());
            totalLengths.put(field, 0L);
            fieldDocCounts.put(field, 0);
        }

        for (VocabularyDocument document : documents) {
            documentMap.put(document.id(), document);

            for (SearchField field : SearchField.values()) {
                List<String> tokens = tokensForField(tokenizer, field, document);

                if (tokens.isEmpty()) {
                    continue;
                }

                fieldLengths.get(field).put(document.id(), tokens.size());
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
                            .put(document.id(), entry.getValue());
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
                Collections.unmodifiableMap(fieldDocCounts)
        );
    }

    private static List<String> tokensForField(
            TextTokenizer tokenizer,
            SearchField field,
            VocabularyDocument document) {

        return switch (field) {
            case TERM_EN -> "en".equals(document.language())
                    ? tokenizer.tokenizeEnglish(document.term())
                    : List.of();
            case TERM_JA -> "ja".equals(document.language())
                    ? tokenizer.tokenizeJapanese(document.term())
                    : List.of();
            case EXPLANATION -> tokenizer.tokenizeChinese(
                    document.chineseExplanation());
        };
    }

    public Collection<VocabularyDocument> documents() {
        return documents.values();
    }

    public VocabularyDocument document(long id) {
        return documents.get(id);
    }

    public Map<Long, Integer> postings(SearchField field, String term) {
        return postings.get(field).getOrDefault(term, Map.of());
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
