package com.vocabnotes.dto;

public record RelatedVocabularyResponse(
    Long id,
    String term,
    String language
) {
}
