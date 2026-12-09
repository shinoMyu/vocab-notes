package com.vocabnotes.repository;

import com.vocabnotes.entity.NoteTag;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface NoteTagRepository extends JpaRepository<NoteTag, Long> {

    List<NoteTag> findByVocabularyEntryIdIn(
            Collection<Long> vocabularyEntryIds
    );

    boolean existsByVocabularyEntryIdAndTagId(
            Long vocabularyEntryId,
            Long tagId
    );

    void deleteByVocabularyEntryIdAndTagId(
            Long vocabularyEntryId,
            Long tagId
    );
}
