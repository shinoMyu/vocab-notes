package com.vocabnotes.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "vocabulary_tag",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_vocabulary_tag",
            columnNames = {"vocabulary_entry_id", "tag_id"}
        )
    }
)
@Getter
@Setter
@NoArgsConstructor
public class VocabularyTag {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "vocabulary_entry_id", nullable = false)
    private Long vocabularyEntryId;

    @Column(name = "tag_id", nullable = false)
    private Long tagId;
}
