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
