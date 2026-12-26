package com.vocabnotes.dto;

public record VocabularySearchResult(
        Long id,
        String source,
        String term,
        String language,
        String chineseExplanation,
        Double score,
        Double bm25Score,
        Double cosineScore,
        Double hybridScore,
        String noteType
) {

    public VocabularySearchResult(
            Long id,
            String source,
            String term,
            String language,
            String chineseExplanation,
            Double score,
            String noteType) {

        this(id, source, term, language, chineseExplanation,
                score, null, null, null, noteType);
    }
}
