package com.vocabnotes.search;

import java.util.Locale;

public record VocabularyDocument(
        long id,
        String language,
        String term,
        String chineseExplanation,
        String lowerTerm,
        String lowerExplanation
) {

    public VocabularyDocument(
            long id,
            String language,
            String term,
            String chineseExplanation) {

        this(
                id,
                language,
                term,
                chineseExplanation,
                term == null ? "" : term.toLowerCase(Locale.ROOT),
                chineseExplanation == null
                        ? ""
                        : chineseExplanation.toLowerCase(Locale.ROOT)
        );
    }
}
