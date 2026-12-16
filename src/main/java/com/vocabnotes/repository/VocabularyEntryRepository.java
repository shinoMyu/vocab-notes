package com.vocabnotes.repository;

import com.vocabnotes.entity.VocabularyEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface VocabularyEntryRepository
        extends JpaRepository<VocabularyEntry, Long> {

    List<VocabularyEntry> findByLanguage(String language);

    boolean existsByLanguageAndTerm(String language, String term);

    Optional<VocabularyEntry> findByLanguageAndTermIgnoreCase(
            String language,
            String term);

    @Query("""
            SELECT v FROM VocabularyEntry v
            WHERE v.language = :language
              AND lower(v.term) IN :lowerTerms
            """)
    List<VocabularyEntry> findByLanguageAndLowerTerms(
            @Param("language") String language,
            @Param("lowerTerms") Collection<String> lowerTerms);
}
