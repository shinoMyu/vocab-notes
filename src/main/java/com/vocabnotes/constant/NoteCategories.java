package com.vocabnotes.constant;

import java.util.List;
import java.util.Map;
import java.util.Set;

public final class NoteCategories {

    // 分類清單需與前端顯示常數同步：
    // frontend/src/pages/Grammar/grammarData.js（GRAMMAR_CATEGORIES）
    // frontend/src/pages/Programming/noteData.js（PROGRAMMING_CATEGORIES）
    // 色調映射在 frontend/src/utils/noteTones.js
    public static final List<String> GRAMMAR = List.of(
            "時態", "語態", "詞類", "助詞", "句型", "接續",
            "語氣與情態", "敬語", "活用", "子句與修飾", "其他");

    public static final List<String> PROGRAMMING = List.of(
            "程式語言", "資料結構", "演算法", "前端", "後端", "資料庫", "工具", "架構");

    public static final Set<String> NOTE_TYPES =
            Set.of("GRAMMAR", "PROGRAMMING", "GENERAL");

    // GENERAL 目前沒有分類欄位，只接受空清單
    private static final Map<String, Set<String>> ALLOWED_BY_TYPE = Map.of(
            "GRAMMAR", Set.copyOf(GRAMMAR),
            "PROGRAMMING", Set.copyOf(PROGRAMMING),
            "GENERAL", Set.of());

    private NoteCategories() {
    }

    public static Set<String> allowedFor(String noteType) {
        return ALLOWED_BY_TYPE.getOrDefault(noteType, Set.of());
    }
}
