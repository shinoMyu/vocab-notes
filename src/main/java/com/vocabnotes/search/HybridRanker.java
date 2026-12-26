package com.vocabnotes.search;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 混合排序的融合步驟：把 BM25 與餘弦兩路得分在候選集內做 min-max 歸一化，
 * 再以 S = alpha * s_bm25 + (1 - alpha) * s_cos 加權求和排序。
 * 候選集為兩路得分鍵的聯集；某路缺少某文件時以 0 計；某路分數全部相等時該路歸一化值一律取 0。
 */
public final class HybridRanker {

    // 與 SearchDocument 的鍵約定一致：詞條（正數鍵）優先於筆記（負數鍵），同來源依 id 升序
    private static final Comparator<Long> KEY_ORDER = Comparator
            .comparingInt((Long key) -> key < 0 ? 1 : 0)
            .thenComparingLong(key -> Math.abs(key));

    private HybridRanker() {
    }

    public record HybridScore(
            long key,
            double bm25Score,
            double cosineScore,
            double normalizedBm25,
            double normalizedCosine,
            double hybridScore
    ) {
    }

    public static List<HybridScore> rank(
            Map<Long, Double> bm25Scores,
            Map<Long, Double> cosineScores,
            double alpha) {

        if (Double.isNaN(alpha) || alpha < 0.0 || alpha > 1.0) {
            throw new IllegalArgumentException("alpha 必須介於 0 與 1 之間");
        }

        Map<Long, Double> bm25 = safeScores(bm25Scores);
        Map<Long, Double> cosine = safeScores(cosineScores);

        Set<Long> candidates = new HashSet<>(bm25.keySet());
        candidates.addAll(cosine.keySet());

        if (candidates.isEmpty()) {
            return List.of();
        }

        Map<Long, Double> normalizedBm25 = normalize(bm25, candidates);
        Map<Long, Double> normalizedCosine = normalize(cosine, candidates);

        List<HybridScore> ranked = new ArrayList<>(candidates.size());

        for (Long key : candidates) {
            double normalizedBm25Score = normalizedBm25.get(key);
            double normalizedCosineScore = normalizedCosine.get(key);

            ranked.add(new HybridScore(
                    key,
                    bm25.getOrDefault(key, 0.0),
                    cosine.getOrDefault(key, 0.0),
                    normalizedBm25Score,
                    normalizedCosineScore,
                    alpha * normalizedBm25Score
                            + (1.0 - alpha) * normalizedCosineScore));
        }

        ranked.sort(Comparator
                .comparingDouble(HybridScore::hybridScore)
                .reversed()
                .thenComparing(HybridScore::key, KEY_ORDER));

        return ranked;
    }

    private static Map<Long, Double> safeScores(Map<Long, Double> source) {

        Map<Long, Double> result = new HashMap<>();

        if (source == null) {
            return result;
        }

        for (Map.Entry<Long, Double> entry : source.entrySet()) {
            if (entry.getKey() != null && entry.getValue() != null) {
                result.put(entry.getKey(), entry.getValue());
            }
        }

        return result;
    }

    private static Map<Long, Double> normalize(
            Map<Long, Double> scores,
            Set<Long> candidates) {

        double min = Double.POSITIVE_INFINITY;
        double max = Double.NEGATIVE_INFINITY;

        for (Long key : candidates) {
            double value = scores.getOrDefault(key, 0.0);
            min = Math.min(min, value);
            max = Math.max(max, value);
        }

        double span = max - min;
        Map<Long, Double> normalized = new HashMap<>();

        for (Long key : candidates) {
            double value = scores.getOrDefault(key, 0.0);
            normalized.put(key, span <= 0.0 ? 0.0 : (value - min) / span);
        }

        return normalized;
    }
}
