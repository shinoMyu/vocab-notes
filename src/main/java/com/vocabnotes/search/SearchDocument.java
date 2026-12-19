package com.vocabnotes.search;

import java.util.Locale;

/**
 * 索引文件的統一模型。key 為索引內部鍵：詞條使用正數 id，
 * 筆記使用負數 id（-noteId），避免兩張資料表的 id 互相碰撞。
 */
public record SearchDocument(
        long key,
        String source,
        long sourceId,
        String language,
        String title,
        String body,
        String noteType,
        String lowerTitle,
        String lowerBody
) {

    // 與前端 Home/index.jsx 及 evaluation/run-eval.mjs 的 source 參數值互為對照
    public static final String SOURCE_VOCABULARY = "vocabulary";
    public static final String SOURCE_NOTE = "note";

    public static SearchDocument vocabulary(
            long id,
            String language,
            String term,
            String chineseExplanation) {

        String title = term == null ? "" : term;
        String body = chineseExplanation == null ? "" : chineseExplanation;

        return new SearchDocument(
                vocabularyKey(id),
                SOURCE_VOCABULARY,
                id,
                language,
                title,
                body,
                null,
                lower(title),
                lower(body));
    }

    public static SearchDocument note(
            long id,
            String noteType,
            String language,
            String title,
            String plainContent) {

        String safeTitle = title == null ? "" : title;
        String body = plainContent == null ? "" : plainContent;

        return new SearchDocument(
                noteKey(id),
                SOURCE_NOTE,
                id,
                language,
                safeTitle,
                body,
                noteType,
                lower(safeTitle),
                lower(body));
    }

    public static long vocabularyKey(long id) {
        return id;
    }

    public static long noteKey(long id) {
        return -id;
    }

    public boolean isNote() {
        return SOURCE_NOTE.equals(source);
    }

    public boolean isVocabulary() {
        return SOURCE_VOCABULARY.equals(source);
    }

    private static String lower(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT);
    }
}
