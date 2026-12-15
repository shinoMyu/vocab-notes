package com.vocabnotes.search;

public record VocabularyDocument(
        long id,
        String language,
        String term,
        String chineseExplanation
) {
}
