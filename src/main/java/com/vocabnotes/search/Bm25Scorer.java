package com.vocabnotes.search;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * BM25 評分實作。IDF 與詞頻長度正規化公式參考
 * Robertson &amp; Zaragoza (2009) [10] 與 Manning et al. (2008) [12] 第 11 章：
 * k1 = 1.2、b = 0.75，IDF = ln(1 + (N - df + 0.5) / (df + 0.5))。
 * 各欄位分開計分後再加權求和，為簡化版的 fielded BM25（BM25F）。
 */
public final class Bm25Scorer {

    public static final double K1 = 1.2;
    public static final double B = 0.75;

    private Bm25Scorer() {
    }

    public record ScoredDocument(long id, double score) {
    }

    public static List<ScoredDocument> score(
            InvertedIndex index,
            Map<SearchField, List<String>> queryTokensByField) {

        Map<Long, Double> scores = new HashMap<>();

        for (Map.Entry<SearchField, List<String>> entry :
                queryTokensByField.entrySet()) {

            SearchField field = entry.getKey();
            int docCount = index.docCount(field);
            double avgLength = index.avgFieldLength(field);

            if (docCount == 0 || avgLength <= 0) {
                continue;
            }

            Set<String> queryTerms = new LinkedHashSet<>(entry.getValue());

            for (String term : queryTerms) {
                Map<Long, Integer> postings = index.postings(field, term);
                int docFrequency = postings.size();

                if (docFrequency == 0) {
                    continue;
                }

                double idf = Math.log(
                        1.0 + (docCount - docFrequency + 0.5)
                                / (docFrequency + 0.5));

                for (Map.Entry<Long, Integer> posting : postings.entrySet()) {
                    long documentId = posting.getKey();
                    int termFrequency = posting.getValue();
                    int documentLength = index.docLength(field, documentId);

                    double lengthNorm = K1 * (1 - B
                            + B * documentLength / avgLength);
                    double termScore = idf
                            * (termFrequency * (K1 + 1))
                            / (termFrequency + lengthNorm);

                    scores.merge(
                            documentId,
                            field.weight() * termScore,
                            Double::sum
                    );
                }
            }
        }

        List<ScoredDocument> results = new ArrayList<>();

        for (Map.Entry<Long, Double> entry : scores.entrySet()) {
            results.add(new ScoredDocument(entry.getKey(), entry.getValue()));
        }

        results.sort(Comparator
                .comparingDouble(ScoredDocument::score)
                .reversed()
                .thenComparingLong(ScoredDocument::id));

        return results;
    }
}
