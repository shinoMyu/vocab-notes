package com.vocabnotes.dto;

public record RelationRecommendationResponse(
    Long relationId,
    Long entryId,
    String term,
    String language,
    String chineseExplanation,
    Double similarityScore,
    boolean confirmed
) {
}
