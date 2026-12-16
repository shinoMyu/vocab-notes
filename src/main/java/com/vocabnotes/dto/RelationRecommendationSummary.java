package com.vocabnotes.dto;

import java.util.List;

public record RelationRecommendationSummary(
    List<RelationRecommendationResponse> confirmed,
    List<RelationRecommendationResponse> pending
) {
}
