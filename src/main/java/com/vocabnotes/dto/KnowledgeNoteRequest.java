package com.vocabnotes.dto;

import java.util.List;

public record KnowledgeNoteRequest(
    String noteType,
    String language,
    String title,
    List<String> categories,
    Long parentId,
    String content,
    List<Long> relatedVocabularyIds
) {
}
