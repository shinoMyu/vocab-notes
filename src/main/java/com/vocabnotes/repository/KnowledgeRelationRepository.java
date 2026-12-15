package com.vocabnotes.repository;

import com.vocabnotes.entity.KnowledgeRelation;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface KnowledgeRelationRepository
        extends JpaRepository<KnowledgeRelation, Long> {

    List<KnowledgeRelation>
    findBySourceTypeAndSourceIdAndTargetTypeAndRelationTypeOrderByIdAsc(
            String sourceType,
            Long sourceId,
            String targetType,
            String relationType);

    List<KnowledgeRelation>
    findBySourceTypeAndSourceIdInAndTargetTypeAndRelationTypeOrderByIdAsc(
            String sourceType,
            Collection<Long> sourceIds,
            String targetType,
            String relationType);

    List<KnowledgeRelation>
    findByTargetTypeAndTargetIdAndSourceTypeAndRelationTypeOrderByIdDesc(
            String targetType,
            Long targetId,
            String sourceType,
            String relationType);

    @Modifying(flushAutomatically = true)
    @Query("""
            delete from KnowledgeRelation r
            where r.sourceType = :sourceType
              and r.sourceId = :sourceId
              and r.targetType = :targetType
              and r.relationType = :relationType
            """)
    void deleteBySourceAndTarget(
            @Param("sourceType") String sourceType,
            @Param("sourceId") Long sourceId,
            @Param("targetType") String targetType,
            @Param("relationType") String relationType);

    @Modifying(flushAutomatically = true)
    @Query("""
            delete from KnowledgeRelation r
            where r.sourceType = :sourceType
              and r.sourceId = :sourceId
            """)
    void deleteBySource(
            @Param("sourceType") String sourceType,
            @Param("sourceId") Long sourceId);

    @Modifying(flushAutomatically = true)
    @Query("""
            delete from KnowledgeRelation r
            where r.targetType = :targetType
              and r.targetId = :targetId
            """)
    void deleteByTarget(
            @Param("targetType") String targetType,
            @Param("targetId") Long targetId);
}
