package com.vocabnotes.dto;

import java.time.LocalDateTime;
import java.util.List;

public record VocabularyResponse(
    Long id,
    String language,
    String term,
    String chineseExplanation,
    String pronunciation,
    List<String> partOfSpeech,
    Integer frequencyRating,
    String etymology,
    String usageNotes,
    String katakana,
    String relatedTerm,
    List<CounterpartResponse> counterparts,
    List<InflectionResponse> inflections,
    List<CollocationResponse> collocations,
    List<ExampleResponse> examples,
    List<TagResponse> tags,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {
}
