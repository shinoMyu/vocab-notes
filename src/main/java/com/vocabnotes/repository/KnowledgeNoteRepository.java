package com.vocabnotes.repository;

import com.vocabnotes.entity.KnowledgeNote;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface KnowledgeNoteRepository
        extends JpaRepository<KnowledgeNote, Long> {

    List<KnowledgeNote> findAllByOrderByUpdatedAtDescIdDesc();

    List<KnowledgeNote> findByNoteTypeOrderByUpdatedAtDescIdDesc(
            String noteType);

    List<KnowledgeNote> findByLanguageOrderByUpdatedAtDescIdDesc(
            String language);

    List<KnowledgeNote> findByNoteTypeAndLanguageOrderByUpdatedAtDescIdDesc(
            String noteType,
            String language);

    boolean existsByParentId(Long parentId);
}
