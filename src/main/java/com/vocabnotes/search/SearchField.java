package com.vocabnotes.search;

public enum SearchField {
    TERM_EN("term_en", 2.0),
    TERM_JA("term_ja", 2.0),
    EXPLANATION("explanation", 1.0);

    private final String indexName;
    private final double weight;

    SearchField(String indexName, double weight) {
        this.indexName = indexName;
        this.weight = weight;
    }

    public String indexName() {
        return indexName;
    }

    public double weight() {
        return weight;
    }
}
