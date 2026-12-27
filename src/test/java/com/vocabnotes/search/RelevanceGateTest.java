package com.vocabnotes.search;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RelevanceGateTest {

    private final TextTokenizer tokenizer = new TextTokenizer();
    private final SearchDocument vocabulary = SearchDocument.vocabulary(
            1, "ja", "テスト", "對某件事感到疑惑");
    private final SearchDocument note = SearchDocument.note(
            2, "GRAMMAR", null, "條件判斷", "條件成立時感到滿意");
    private final SearchDocument englishNote = SearchDocument.note(
            3, "PROGRAMMING", "en", "Hook 指南", "非同步操作的說明");
    private final InvertedIndex index = InvertedIndex.build(
            List.of(vocabulary, note, englishNote), tokenizer);

    @Test
    void vocabularyPassesThroughSharedBigram() {

        assertTrue(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("對", "某")),
                Set.of("某件"),
                tokenizer));
    }

    @Test
    void vocabularyPassesThroughSharedHanCharacters() {

        assertTrue(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("感")),
                Set.of("感疑", "惑對", "某事"),
                tokenizer));
    }

    @Test
    void vocabularyRejectsWhenOnlyWeakOverlap() {

        assertFalse(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("對")),
                Set.of("好奇", "奇想"),
                tokenizer));
    }

    @Test
    void passesWithoutChineseBigrams() {

        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("條件")),
                Set.of(),
                tokenizer));
    }

    @Test
    void passesWhenNonHanTermMatches() {

        assertTrue(RelevanceGate.passes(
                index,
                englishNote,
                Map.of(SearchField.NOTE_TITLE, List.of("hook")),
                Set.of("好奇", "奇想"),
                tokenizer));
    }

    @Test
    void notePassesWhenShortQuerySharesOneBigram() {

        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("滿意"),
                tokenizer));
    }

    @Test
    void longNoteQueryRequiresTwoSharedBigrams() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("感到", "好奇", "奇想", "想到"),
                tokenizer));
        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("感到", "滿意", "好奇", "奇想"),
                tokenizer));
    }

    @Test
    void noteMustShareAtLeastOneThirdOfQueryBigrams() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("滿意", "感到", "另外", "別的", "文字", "詞語", "測試"),
                tokenizer));
        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("滿意", "感到", "另外", "別的", "文字", "詞語"),
                tokenizer));
    }

    @Test
    void rejectsNoteMatchingOnlyHanTerms() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                Set.of("好奇"),
                tokenizer));
    }
}
