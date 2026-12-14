package com.vocabnotes.repository;

import com.vocabnotes.entity.Tag;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TagRepository extends JpaRepository<Tag, Long> {

    List<Tag> findByCategoryOrderByNameAsc(String category);

    List<Tag> findByCategoryAndAppliesEnTrueOrderByNameAsc(String category);

    List<Tag> findByCategoryAndAppliesJaTrueOrderByNameAsc(String category);

    boolean existsByNameAndCategory(String name, String category);

    boolean existsByNameAndCategoryAndIdNot(
            String name,
            String category,
            Long id
    );
}
