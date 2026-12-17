package com.vocabnotes.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "vocabulary_entry",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_vocab_language_term",
            columnNames = {"language", "term"}
        )
    }
)
@Getter
@Setter
@NoArgsConstructor
public class VocabularyEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 10)
    private String language;

    @Column(nullable = false, length = 200)
    private String term;

    @Column(name = "chinese_explanation", nullable = false, columnDefinition = "TEXT")
    private String chineseExplanation;

    @Column(length = 200)
    private String pronunciation;

    @Column(name = "part_of_speech", length = 100)
    private String partOfSpeech;
    
    @Column(name = "frequency_rating")
    private Byte frequencyRating;

    @Column(columnDefinition = "TEXT")
    private String etymology;

    @Column(columnDefinition = "TEXT")
    private String usageNotes;

    @Column(length = 100)
    private String katakana;

    @Column(name = "related_term", length = 200)
    private String relatedTerm;

    // 詞形變化以 JSON 陣列儲存：[{"label":"過去式","value":"championed"}]
    @Column(columnDefinition = "TEXT")
    private String inflections;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
