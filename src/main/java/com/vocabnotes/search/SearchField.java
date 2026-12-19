package com.vocabnotes.search;

/**
 * 索引欄位與其 BM25 權重。分欄位加權的概念對應 BM25F，
 * 見 Robertson &amp; Zaragoza (2009) [10]。
 */
public enum SearchField {
    TERM_EN("term_en", 2.0),
    TERM_JA("term_ja", 2.0),
    EXPLANATION("explanation", 1.0),
    NOTE_TITLE("note_title", 2.0),
    NOTE_CONTENT("note_content", 1.0);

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
