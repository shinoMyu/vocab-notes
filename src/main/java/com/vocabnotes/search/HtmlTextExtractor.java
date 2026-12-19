package com.vocabnotes.search;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 把 Tiptap 產生的 HTML 轉成純文字，供全文索引與關鍵字比對使用。
 * 區塊標籤以空白分隔，行內標籤直接移除，避免把 C / ++ 這類行內樣式切開。
 */
public final class HtmlTextExtractor {

    private static final Pattern SCRIPT_OR_STYLE = Pattern.compile(
            "(?is)<(script|style)\\b[^>]*>.*?</\\1>");
    private static final Pattern COMMENT = Pattern.compile("(?s)<!--.*?-->");
    private static final Pattern BLOCK_TAG = Pattern.compile(
            "(?i)</?(?:p|div|li|ul|ol|h[1-6]|blockquote|pre|br|tr|td|th|table|hr)\\b[^>]*>");
    private static final Pattern ANY_TAG = Pattern.compile("(?s)<[^>]*>");
    private static final Pattern DECIMAL_ENTITY = Pattern.compile("&#(\\d{1,7});");
    private static final Pattern HEX_ENTITY = Pattern.compile("&#[xX]([0-9a-fA-F]{1,6});");
    private static final Pattern WHITESPACE = Pattern.compile("[\\s\\u00A0\\u3000]+");

    private static final Map<String, String> NAMED_ENTITIES = Map.ofEntries(
            Map.entry("&nbsp;", " "),
            Map.entry("&lt;", "<"),
            Map.entry("&gt;", ">"),
            Map.entry("&quot;", "\""),
            Map.entry("&#39;", "'"),
            Map.entry("&apos;", "'"),
            Map.entry("&amp;", "&"));

    private HtmlTextExtractor() {
    }

    public static String toPlainText(String html) {

        if (html == null || html.isBlank()) {
            return "";
        }

        String text = SCRIPT_OR_STYLE.matcher(html).replaceAll(" ");
        text = COMMENT.matcher(text).replaceAll(" ");
        text = BLOCK_TAG.matcher(text).replaceAll(" ");
        text = ANY_TAG.matcher(text).replaceAll("");
        text = decodeNumericEntities(text, HEX_ENTITY);
        text = decodeNumericEntities(text, DECIMAL_ENTITY);

        for (Map.Entry<String, String> entity : NAMED_ENTITIES.entrySet()) {
            text = text.replace(entity.getKey(), entity.getValue());
        }

        return WHITESPACE.matcher(text).replaceAll(" ").trim();
    }

    private static String decodeNumericEntities(String text, Pattern pattern) {

        Matcher matcher = pattern.matcher(text);
        StringBuilder builder = new StringBuilder();

        while (matcher.find()) {
            String replacement;

            try {
                int codePoint = Integer.parseInt(
                        matcher.group(1),
                        pattern == HEX_ENTITY ? 16 : 10);
                replacement = Character.isValidCodePoint(codePoint)
                        ? new String(Character.toChars(codePoint))
                        : "";
            } catch (NumberFormatException exception) {
                replacement = matcher.group();
            }

            matcher.appendReplacement(builder, Matcher.quoteReplacement(replacement));
        }

        matcher.appendTail(builder);
        return builder.toString();
    }
}
