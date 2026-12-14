package com.vocabnotes.dto;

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
    List<InflectionResponse> inflections,
    List<CollocationResponse> collocations,
    List<ExampleResponse> examples,
    List<TagResponse> tags
) {
}
