package com.vocabnotes.search;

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
 * 「回到原本的狀態」對應「恢復原狀」）；筆記篇幅長、偶發重疊多，
 * 另要求共享 bigram 覆蓋查詢至少三分之一，且不接受實字重疊的放寬。
 * 兩者皆可藉命中查詢中的非漢字詞項（英文、假名）通過。
 * 英文、日文查詢沒有漢字 bigram，不過濾。
 */
public final class RelevanceGate {

    private static final int LONG_QUERY_BIGRAMS = 4;
    private static final int NOTE_COVERAGE_DENOMINATOR = 3;
    private static final int MIN_SHARED_HAN_CHARS = 3;
    private static final String STOP_CHARS =
            "的了在是有和與或一不個這那其之也就都很會能可要把將被讓上下中時後前裡外到";
    private static final Set<Integer> STOP_CODE_POINTS =
            STOP_CHARS.codePoints().boxed().collect(Collectors.toSet());

    private RelevanceGate() {
    }

    public static boolean passes(
            InvertedIndex index,
            SearchDocument document,
            Map<SearchField, List<String>> queryTokensByField,
            Set<String> queryBigrams,
            TextTokenizer tokenizer) {

        if (queryBigrams == null || queryBigrams.isEmpty()) {
            return true;
        }

        int bigramCount = queryBigrams.size();
        int required = bigramCount >= LONG_QUERY_BIGRAMS ? 2 : 1;

        String text = document.title() + "\n" + document.body();
        Set<String> documentBigrams = new HashSet<>(
                tokenizer.tokenizeChineseBigrams(text));

        int shared = 0;
        for (String bigram : queryBigrams) {
            if (documentBigrams.contains(bigram)) {
                shared++;
            }
        }

        if (shared >= required
                && (!document.isNote()
                || shared * NOTE_COVERAGE_DENOMINATOR >= bigramCount)) {
            return true;
        }

        if (!document.isNote() && sharesEnoughHanCharacters(queryBigrams, text)) {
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

    private static boolean sharesEnoughHanCharacters(
            Set<String> queryBigrams,
            String documentText) {

        Set<Integer> queryChars = new HashSet<>();
        for (String bigram : queryBigrams) {
            bigram.codePoints().forEach(queryChars::add);
        }

        Set<Integer> documentChars = new HashSet<>();
        documentText.codePoints()
                .filter(codePoint -> Character.UnicodeScript.of(codePoint)
                        == Character.UnicodeScript.HAN)
                .forEach(documentChars::add);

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

    private static boolean containsHan(String term) {
        return term.codePoints().anyMatch(codePoint ->
                Character.UnicodeScript.of(codePoint)
                        == Character.UnicodeScript.HAN);
    }
}
