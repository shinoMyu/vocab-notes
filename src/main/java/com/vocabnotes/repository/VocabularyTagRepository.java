package com.vocabnotes.repository;

import com.vocabnotes.entity.VocabularyTag;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface VocabularyTagRepository
        extends JpaRepository<VocabularyTag, Long> {

    List<VocabularyTag> findByVocabularyEntryIdIn(
            Collection<Long> vocabularyEntryIds
    );

    // 併發重複套用同一標籤時，由唯一鍵忽略重複列而不是回 500
    @Modifying
    @Query(value = """
            INSERT IGNORE INTO vocabulary_tag (vocabulary_entry_id, tag_id)
            VALUES (:entryId, :tagId)
            """, nativeQuery = true)
    int insertIgnoreVocabularyTag(
            @Param("entryId") Long entryId,
            @Param("tagId") Long tagId
    );

    void deleteByVocabularyEntryIdAndTagId(
            Long vocabularyEntryId,
            Long tagId
    );
}
