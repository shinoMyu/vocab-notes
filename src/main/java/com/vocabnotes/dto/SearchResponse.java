package com.vocabnotes.dto;

import java.util.List;

public record SearchResponse(
        String query,
        String mode,
        int total,
        List<VocabularySearchResult> results
) {
}
