package com.vocabnotes.dto;

public record VocabularySearchResult(
        Long id,
        String source,
        String term,
        String language,
        String chineseExplanation,
        Double score,
        String noteType
) {
}
