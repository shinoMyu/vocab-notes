package com.vocabnotes.search;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 查詢與詞條中文釋義的 TF-IDF 餘弦相似度，供 hybrid 檢索使用。
 * 詞項由呼叫端以與推薦模組相同的漢字 bigram 規則切分；
 * 權重公式同 RelationRecommendationService：
 * w = (1 + ln tf) × idf，idf = ln((N + 1) / (df + 1)) + 1。
 */
public final class TfidfCosineScorer {

    private TfidfCosineScorer() {
    }

    public static Map<Long, Double> score(
            InvertedIndex index,
            List<String> queryTokens) {

        Map<Long, Double> result = new HashMap<>();

        if (queryTokens == null || queryTokens.isEmpty()) {
            return result;
        }

        int docCount = index.docCount(SearchField.EXPLANATION);
        Map<String, Map<Long, Integer>> postings =
                index.postingsForField(SearchField.EXPLANATION);

        if (docCount == 0 || postings.isEmpty()) {
            return result;
        }

        Map<String, Integer> queryTermFrequencies = new HashMap<>();
        for (String token : queryTokens) {
            queryTermFrequencies.merge(token, 1, Integer::sum);
        }

        Map<String, Double> queryWeights = new HashMap<>();
        double querySumSquares = 0;

        for (Map.Entry<String, Integer> entry : queryTermFrequencies.entrySet()) {
            Map<Long, Integer> termPostings = postings.get(entry.getKey());

            if (termPostings == null || termPostings.isEmpty()) {
                continue;
            }

            double idf = idf(docCount, termPostings.size());
            double weight = (1.0 + Math.log(entry.getValue())) * idf;

            queryWeights.put(entry.getKey(), weight);
            querySumSquares += weight * weight;
        }

        if (querySumSquares == 0) {
            return result;
        }

        double queryNorm = Math.sqrt(querySumSquares);
        Map<Long, Double> documentSumSquares = new HashMap<>();
        Map<Long, Double> dotProducts = new HashMap<>();

        for (Map.Entry<String, Map<Long, Integer>> termEntry : postings.entrySet()) {
            int docFrequency = termEntry.getValue().size();
            double idf = idf(docCount, docFrequency);
            Double queryWeight = queryWeights.get(termEntry.getKey());

            for (Map.Entry<Long, Integer> posting : termEntry.getValue().entrySet()) {
                double documentWeight = (1.0 + Math.log(posting.getValue())) * idf;
                long documentId = posting.getKey();

                documentSumSquares.merge(
                        documentId, documentWeight * documentWeight, Double::sum);

                if (queryWeight != null) {
                    dotProducts.merge(
                            documentId, queryWeight * documentWeight, Double::sum);
                }
            }
        }

        for (Map.Entry<Long, Double> entry : dotProducts.entrySet()) {
            double documentNorm = Math.sqrt(
                    documentSumSquares.getOrDefault(entry.getKey(), 0.0));

            if (documentNorm > 0) {
                result.put(entry.getKey(),
                        entry.getValue() / (queryNorm * documentNorm));
            }
        }

        return result;
    }

    private static double idf(int docCount, int docFrequency) {
        return Math.log((double) (docCount + 1) / (docFrequency + 1)) + 1.0;
    }
}
