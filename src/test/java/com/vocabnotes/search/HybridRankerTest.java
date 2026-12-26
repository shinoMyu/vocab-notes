package com.vocabnotes.search;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HybridRankerTest {

    @Test
    void fusesNormalizedScoresByAlpha() {

        List<HybridRanker.HybridScore> ranked = HybridRanker.rank(
                Map.of(1L, 6.0, 2L, 2.0),
                Map.of(1L, 0.2, 2L, 0.8),
                0.7);

        assertEquals(2, ranked.size());
        assertEquals(1L, ranked.get(0).key());
        assertEquals(1.0, ranked.get(0).normalizedBm25(), 1e-9);
        assertEquals(0.0, ranked.get(0).normalizedCosine(), 1e-9);
        assertEquals(0.7, ranked.get(0).hybridScore(), 1e-9);

        assertEquals(2L, ranked.get(1).key());
        assertEquals(0.0, ranked.get(1).normalizedBm25(), 1e-9);
        assertEquals(1.0, ranked.get(1).normalizedCosine(), 1e-9);
        assertEquals(0.3, ranked.get(1).hybridScore(), 1e-9);
    }

    @Test
    void unionsCandidatesAndTreatsMissingScoresAsZero() {

        List<HybridRanker.HybridScore> ranked = HybridRanker.rank(
                Map.of(1L, 5.0),
                Map.of(2L, 0.5),
                0.7);

        assertEquals(2, ranked.size());
        assertEquals(1L, ranked.get(0).key());
        assertEquals(0.7, ranked.get(0).hybridScore(), 1e-9);
        assertEquals(2L, ranked.get(1).key());
        assertEquals(0.0, ranked.get(1).bm25Score(), 1e-9);
        assertEquals(0.3, ranked.get(1).hybridScore(), 1e-9);
    }

    @Test
    void constantSignalNormalizesToZero() {

        List<HybridRanker.HybridScore> ranked = HybridRanker.rank(
                Map.of(1L, 4.0, 2L, 2.0),
                Map.of(1L, 0.3, 2L, 0.3),
                0.7);

        assertEquals(1L, ranked.get(0).key());
        assertEquals(0.7, ranked.get(0).hybridScore(), 1e-9);
        assertEquals(2L, ranked.get(1).key());
        assertEquals(0.0, ranked.get(1).hybridScore(), 1e-9);
        assertEquals(0.0, ranked.get(1).normalizedCosine(), 1e-9);
    }

    @Test
    void equalHybridScoresBreakTieByVocabularyBeforeNoteThenId() {

        List<HybridRanker.HybridScore> ranked = HybridRanker.rank(
                Map.of(5L, 3.0, 2L, 3.0, -2L, 3.0, -5L, 3.0),
                Map.of(5L, 0.5, 2L, 0.5, -2L, 0.5, -5L, 0.5),
                0.5);

        assertEquals(List.of(2L, 5L, -2L, -5L),
                ranked.stream().map(HybridRanker.HybridScore::key).toList());
    }

    @Test
    void alphaBoundariesSelectSingleSignal() {

        List<HybridRanker.HybridScore> bm25Only = HybridRanker.rank(
                Map.of(1L, 1.0, 2L, 9.0),
                Map.of(1L, 0.9, 2L, 0.1),
                1.0);
        assertEquals(2L, bm25Only.get(0).key());
        assertEquals(1.0, bm25Only.get(0).hybridScore(), 1e-9);

        List<HybridRanker.HybridScore> cosineOnly = HybridRanker.rank(
                Map.of(1L, 1.0, 2L, 9.0),
                Map.of(1L, 0.9, 2L, 0.1),
                0.0);
        assertEquals(1L, cosineOnly.get(0).key());
        assertEquals(1.0, cosineOnly.get(0).hybridScore(), 1e-9);
    }

    @Test
    void emptyOrNullInputsReturnEmptyList() {

        assertTrue(HybridRanker.rank(Map.of(), Map.of(), 0.7).isEmpty());
        assertTrue(HybridRanker.rank(null, null, 0.7).isEmpty());
    }

    @Test
    void rejectsAlphaOutsideUnitInterval() {

        assertThrows(IllegalArgumentException.class,
                () -> HybridRanker.rank(Map.of(1L, 1.0), Map.of(), -0.1));
        assertThrows(IllegalArgumentException.class,
                () -> HybridRanker.rank(Map.of(1L, 1.0), Map.of(), 1.1));
        assertThrows(IllegalArgumentException.class,
                () -> HybridRanker.rank(Map.of(1L, 1.0), Map.of(), Double.NaN));
    }
}
