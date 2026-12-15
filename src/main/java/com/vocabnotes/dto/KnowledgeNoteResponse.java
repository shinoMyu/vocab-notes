package com.vocabnotes.dto;

import java.time.LocalDateTime;
import java.util.List;

public record KnowledgeNoteResponse(
    Long id,
    String noteType,
    String language,
    String title,
    List<String> categories,
    String content,
    List<RelatedVocabularyResponse> relatedVocabulary,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {
}
