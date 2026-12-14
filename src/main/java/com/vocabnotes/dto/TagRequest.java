package com.vocabnotes.dto;

public record TagRequest(
    String name,
    String color,
    Boolean appliesEn,
    Boolean appliesJa
) {
}
