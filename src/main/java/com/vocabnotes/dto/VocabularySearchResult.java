package com.vocabnotes.dto;

public record VocabularySearchResult(
        Long id,
        String term,
        String language,
        String chineseExplanation,
        Double score
) {
}
