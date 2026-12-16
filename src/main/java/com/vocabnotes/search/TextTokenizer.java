package com.vocabnotes.search;

import org.apache.lucene.analysis.Analyzer;
import org.apache.lucene.analysis.TokenStream;
import org.apache.lucene.analysis.cn.smart.SmartChineseAnalyzer;
import org.apache.lucene.analysis.ja.JapaneseAnalyzer;
import org.apache.lucene.analysis.standard.StandardAnalyzer;
import org.apache.lucene.analysis.tokenattributes.CharTermAttribute;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 英、日、中多語分詞。分析器選用參考 Apache Lucene Analyzer 官方文件 [15]：
 * 英文用 StandardAnalyzer、日文用 JapaneseAnalyzer（kuromoji）、
 * 中文因無詞邊界改用 SmartChineseAnalyzer，中文分詞議題另見 [9]。
 */
@Component
public class TextTokenizer {

    private final Analyzer englishAnalyzer = new StandardAnalyzer();
    private final Analyzer japaneseAnalyzer = new JapaneseAnalyzer();
    private final Analyzer chineseAnalyzer = new SmartChineseAnalyzer();

    public List<String> tokenizeEnglish(String text) {
        return tokenize(englishAnalyzer, SearchField.TERM_EN, text);
    }

    public List<String> tokenizeJapanese(String text) {
        return tokenize(japaneseAnalyzer, SearchField.TERM_JA, text);
    }

    public List<String> tokenizeChinese(String text) {
        return tokenize(chineseAnalyzer, SearchField.EXPLANATION, text);
    }

    /**
     * 推薦用的中文詞項：取連續漢字片段並切成長度為 2 的 bigram。
     * SmartChineseAnalyzer 的詞典偏向簡體，繁體短釋義（如「修復」）容易被拆成
     * 單字，推薦時單字重疊會造成誤配，因此改為不依賴詞典的二元切分。
     */
    public List<String> tokenizeChineseBigrams(String text) {

        if (text == null || text.isBlank()) {
            return List.of();
        }

        List<String> tokens = new ArrayList<>();
        List<Integer> run = new ArrayList<>();

        for (int index = 0; index < text.length(); ) {
            int codePoint = text.codePointAt(index);
            index += Character.charCount(codePoint);

            if (Character.UnicodeScript.of(codePoint)
                    == Character.UnicodeScript.HAN) {
                run.add(codePoint);
            } else {
                appendBigrams(run, tokens);
                run.clear();
            }
        }

        appendBigrams(run, tokens);
        return tokens;
    }

    private void appendBigrams(List<Integer> run, List<String> tokens) {

        for (int index = 0; index + 1 < run.size(); index++) {
            tokens.add(new StringBuilder()
                    .appendCodePoint(run.get(index))
                    .appendCodePoint(run.get(index + 1))
                    .toString());
        }
    }

    private List<String> tokenize(
            Analyzer analyzer,
            SearchField field,
            String text) {

        if (text == null || text.isBlank()) {
            return List.of();
        }

        List<String> tokens = new ArrayList<>();

        try (TokenStream stream =
                     analyzer.tokenStream(field.indexName(), text)) {

            CharTermAttribute attribute =
                    stream.addAttribute(CharTermAttribute.class);

            stream.reset();

            while (stream.incrementToken()) {
                tokens.add(attribute.toString());
            }

            stream.end();
        } catch (IOException exception) {
            throw new IllegalStateException("文字分詞失敗", exception);
        }

        return tokens;
    }
}
