package com.vocabnotes.search;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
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

    private RelevanceGate.QueryContext context(
            InvertedIndex target,
            Set<String> bigrams) {

        return RelevanceGate.QueryContext.from(
                target, String.join(" ", bigrams), tokenizer);
    }

    @Test
    void vocabularyPassesThroughSharedBigram() {

        assertTrue(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("對", "某")),
                context(index, Set.of("某件"))));
    }

    @Test
    void vocabularyPassesThroughSharedHanCharacters() {

        assertTrue(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("感")),
                context(index, Set.of("感疑", "惑對", "疑感"))));
    }

    @Test
    void vocabularyRejectsWhenOnlyWeakOverlap() {

        assertFalse(RelevanceGate.passes(
                index,
                vocabulary,
                Map.of(SearchField.EXPLANATION, List.of("對")),
                context(index, Set.of("好奇", "奇想"))));
    }

    @Test
    void passesWithoutChineseBigrams() {

        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("條件")),
                context(index, Set.of())));
    }

    @Test
    void passesWhenNonHanTermMatches() {

        assertTrue(RelevanceGate.passes(
                index,
                englishNote,
                Map.of(SearchField.NOTE_TITLE, List.of("hook")),
                context(index, Set.of("好奇", "奇想"))));
    }

    @Test
    void notePassesWhenShortQuerySharesOneBigram() {

        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                context(index, Set.of("滿意"))));
    }

    @Test
    void longNoteQueryRequiresTwoSharedBigrams() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                context(index, Set.of("感到", "好奇", "奇想", "想到"))));
        assertTrue(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                context(index, Set.of("感到", "滿意", "好奇", "奇想"))));
    }

    @Test
    void longNoteQueryRequiresIdfWeightedCoverage() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                context(index, Set.of(
                        "感到", "滿意", "好奇", "奇想", "另外", "別的"))));
    }

    @Test
    void longNoteQueryRejectsOnlyCommonBigrams() {

        List<SearchDocument> documents = new ArrayList<>();
        for (int id = 10; id < 23; id++) {
            documents.add(SearchDocument.note(
                    id, "PROGRAMMING", null,
                    "筆記" + id, "東西 回到 原本 狀態"));
        }

        InvertedIndex commonIndex = InvertedIndex.build(documents, tokenizer);

        assertFalse(RelevanceGate.passes(
                commonIndex,
                documents.get(0),
                Map.of(),
                context(commonIndex, Set.of("東西", "回到", "原本", "狀態"))));
    }

    @Test
    void longNoteQueryPassesWithRareBigram() {

        List<SearchDocument> documents = new ArrayList<>();
        for (int id = 10; id < 22; id++) {
            documents.add(SearchDocument.note(
                    id, "PROGRAMMING", null,
                    "筆記" + id, "東西 回到 原本 狀態"));
        }

        SearchDocument rareNote = SearchDocument.note(
                22, "PROGRAMMING", null, "還原", "東西 回到 原本 狀態 詞語");
        documents.add(rareNote);
        InvertedIndex rareIndex = InvertedIndex.build(documents, tokenizer);

        assertTrue(RelevanceGate.passes(
                rareIndex,
                rareNote,
                Map.of(),
                context(rareIndex, Set.of("東西", "回到", "原本", "狀態", "詞語"))));
    }

    @Test
    void rejectsNoteMatchingOnlyHanTerms() {

        assertFalse(RelevanceGate.passes(
                index,
                note,
                Map.of(SearchField.NOTE_CONTENT, List.of("感到")),
                context(index, Set.of("好奇"))));
    }

    @Test
    void vocabularyIgnoresStopCharacterBigramsForLongQuery() {

        SearchDocument odd = SearchDocument.vocabulary(
                10, "ja", "不思議に思う", "覺得不可思議、感到奇怪、對某事感到疑惑");
        SearchDocument curious = SearchDocument.vocabulary(
                11, "ja", "気になる", "在意、好奇、想知道、掛念、介意");
        SearchDocument contribute = SearchDocument.vocabulary(
                12, "ja", "貢獻する", "貢獻、做出貢獻、對某事有所助益");
        InvertedIndex queryIndex = InvertedIndex.build(
                List.of(odd, curious, contribute), tokenizer);
        String queryText = "對某件事感到好奇想知道";
        RelevanceGate.QueryContext queryContext =
                RelevanceGate.QueryContext.from(
                        queryIndex, queryText, tokenizer);
        Map<SearchField, List<String>> queryTokens =
                Map.of(SearchField.EXPLANATION,
                        tokenizer.tokenizeChinese(queryText));

        assertFalse(RelevanceGate.passes(
                queryIndex, odd, queryTokens, queryContext));
        assertTrue(RelevanceGate.passes(
                queryIndex, curious, queryTokens, queryContext));
        assertFalse(RelevanceGate.passes(
                queryIndex, contribute, queryTokens, queryContext));
    }
}
