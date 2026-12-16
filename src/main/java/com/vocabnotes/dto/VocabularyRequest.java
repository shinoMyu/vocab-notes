package com.vocabnotes.dto;

import java.util.List;

public record VocabularyRequest(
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
    List<String> counterpartTerms,
    List<InflectionRequest> inflections,
    List<CollocationRequest> collocations,
    List<ExampleRequest> examples
) {
}
