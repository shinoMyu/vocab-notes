package com.vocabnotes.search;

import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 中文查詢的相關性門檻。SmartChineseAnalyzer 對繁體長句常切出單字
 * （對、某、事、感、到等），或把長句中的常見詞（知道、感到）切出來，
 * 只命中這些詞的文件多半與查詢無關。因此當查詢含漢字 bigram 時：
 * 詞條需共享足夠的查詢漢字 bigram（長查詢至少 2 個、短查詢至少 1 個），
 * 或與查詢共享至少 3 個相異實字（供改寫查詢仍能找回語意相近的詞條，如
 * 「回到原本的狀態」對應「恢復原狀」）；含停用字／句型骨架字的 bigram
 * （如「對某事感到…」的對、某、事）不計入詞條共享數，避免只重疊句型
 * 而非內容。筆記篇幅長、偶發重疊多，
 * 除共享 bigram 覆蓋查詢至少三分之一外，長查詢另要求 IDF 加權覆蓋率
 * 至少三分之一，且至少命中一個稀有 bigram（文件頻率不超過筆記總數的
 * 十二分之一），避免筆記僅因「東西」「回到」「狀態」等常見詞重疊而入選，
 * 筆記也不接受實字重疊的放寬。兩者皆可藉命中查詢中的非漢字詞項
 * （英文、假名）通過。英文、日文查詢沒有漢字 bigram，不過濾。
 */
public final class RelevanceGate {

    private static final int LONG_QUERY_BIGRAMS = 4;
    private static final int NOTE_COVERAGE_DENOMINATOR = 3;
    private static final double NOTE_MIN_IDF_COVERAGE = 0.33;
    private static final int NOTE_RARE_DF_DIVISOR = 12;
    private static final int MIN_SHARED_HAN_CHARS = 3;
    private static final String STOP_CHARS =
            "的了在是有和與或一不個這那其之也就都很會能可要把將被讓上下中時後前裡外到對某事";
    private static final Set<Integer> STOP_CODE_POINTS =
            STOP_CHARS.codePoints().boxed().collect(Collectors.toSet());

    public record QueryContext(
            Set<String> bigrams,
            Set<String> contentBigrams,
            Set<Integer> hanCharacters,
            int noteCount,
            Map<String, Integer> noteBigramDf) {

        public static QueryContext from(
                InvertedIndex index,
                String query,
                TextTokenizer tokenizer) {

            Set<String> bigrams = new HashSet<>(
                    tokenizer.tokenizeChineseBigrams(query));
            Set<String> contentBigrams = new HashSet<>();
            Set<Integer> hanCharacters = new HashSet<>();
            Map<String, Integer> noteBigramDf = new HashMap<>();
            int noteCount = 0;

            for (String bigram : bigrams) {
                bigram.codePoints().forEach(hanCharacters::add);

                if (!containsStopCharacter(bigram)) {
                    contentBigrams.add(bigram);
                }

                noteBigramDf.put(bigram, 0);
            }

            if (!bigrams.isEmpty()) {
                for (SearchDocument document : index.documents()) {
                    if (!document.isNote()) {
                        continue;
                    }

                    noteCount++;
                    Set<String> documentBigrams = index
                            .documentTerms(document.key())
                            .chineseBigrams();

                    for (String bigram : bigrams) {
                        if (documentBigrams.contains(bigram)) {
                            noteBigramDf.merge(bigram, 1, Integer::sum);
                        }
                    }
                }
            }

            return new QueryContext(
                    Set.copyOf(bigrams),
                    Set.copyOf(contentBigrams),
                    Set.copyOf(hanCharacters),
                    noteCount,
                    Map.copyOf(noteBigramDf));
        }
    }

    private RelevanceGate() {
    }

    public static boolean passes(
            InvertedIndex index,
            SearchDocument document,
            Map<SearchField, List<String>> queryTokensByField,
            QueryContext query) {

        if (query == null || query.bigrams().isEmpty()) {
            return true;
        }

        Set<String> queryBigrams = query.bigrams();
        Set<String> matchBigrams = !document.isNote()
                && !query.contentBigrams().isEmpty()
                ? query.contentBigrams()
                : queryBigrams;
        int bigramCount = queryBigrams.size();
        int required = bigramCount >= LONG_QUERY_BIGRAMS ? 2 : 1;

        InvertedIndex.DocumentTerms documentTerms =
                index.documentTerms(document.key());

        int shared = 0;
        for (String bigram : matchBigrams) {
            if (documentTerms.chineseBigrams().contains(bigram)) {
                shared++;
            }
        }

        boolean sharedEnough = shared >= required;

        if (document.isNote()) {
            sharedEnough = sharedEnough
                    && shared * NOTE_COVERAGE_DENOMINATOR >= bigramCount;

            if (sharedEnough && bigramCount >= LONG_QUERY_BIGRAMS) {
                sharedEnough = passesLongNoteGate(
                        query, documentTerms.chineseBigrams());
            }
        }

        if (sharedEnough) {
            return true;
        }

        if (!document.isNote() && sharesEnoughHanCharacters(
                query.hanCharacters(), documentTerms.hanCharacters())) {
            return true;
        }

        for (Map.Entry<SearchField, List<String>> entry :
                queryTokensByField.entrySet()) {

            SearchField field = entry.getKey();

            if (!appliesTo(document, field)) {
                continue;
            }

            for (String term : new LinkedHashSet<>(entry.getValue())) {
                if (term == null || term.isEmpty() || containsHan(term)) {
                    continue;
                }

                if (index.postings(field, term).containsKey(document.key())) {
                    return true;
                }
            }
        }

        return false;
    }

    private static boolean passesLongNoteGate(
            QueryContext query,
            Set<String> documentBigrams) {

        int rareDfLimit = Math.max(1, query.noteCount() / NOTE_RARE_DF_DIVISOR);
        double matchedIdf = 0;
        double totalIdf = 0;
        boolean hasRareBigram = false;

        for (String bigram : query.bigrams()) {
            int df = query.noteBigramDf().getOrDefault(bigram, 0);
            double idf = Math.log((query.noteCount() + 1.0) / (df + 1.0)) + 1.0;
            totalIdf += idf;

            if (documentBigrams.contains(bigram)) {
                matchedIdf += idf;

                if (df <= rareDfLimit) {
                    hasRareBigram = true;
                }
            }
        }

        return hasRareBigram
                && totalIdf > 0
                && matchedIdf / totalIdf >= NOTE_MIN_IDF_COVERAGE;
    }

    private static boolean sharesEnoughHanCharacters(
            Set<Integer> queryChars,
            Set<Integer> documentChars) {

        int matched = 0;
        for (int codePoint : queryChars) {
            if (!STOP_CODE_POINTS.contains(codePoint)
                    && documentChars.contains(codePoint)
                    && ++matched >= MIN_SHARED_HAN_CHARS) {
                return true;
            }
        }

        return false;
    }

    private static boolean appliesTo(
            SearchDocument document,
            SearchField field) {

        return switch (field) {
            case TERM_EN, TERM_JA, EXPLANATION -> document.isVocabulary();
            case NOTE_TITLE, NOTE_CONTENT -> document.isNote();
        };
    }

    private static boolean containsStopCharacter(String bigram) {
        return bigram.codePoints().anyMatch(
                codePoint -> STOP_CODE_POINTS.contains(codePoint));
    }

    private static boolean containsHan(String term) {
        return term.codePoints().anyMatch(codePoint ->
                Character.UnicodeScript.of(codePoint)
                        == Character.UnicodeScript.HAN);
    }
}
