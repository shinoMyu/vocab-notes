package com.vocabnotes.dto;

import com.vocabnotes.entity.Tag;

public record TagResponse(
    Long id,
    String name,
    String category,
    String color,
    boolean appliesEn,
    boolean appliesJa
) {
    public static TagResponse from(Tag tag) {
        return new TagResponse(
                tag.getId(),
                tag.getName(),
                tag.getCategory(),
                tag.getColor(),
                tag.isAppliesEn(),
                tag.isAppliesJa()
        );
    }
}
