package com.vocabnotes.dto;

import java.util.List;

public record NoteReferenceResponse(
    Long id,
    String noteType,
    String language,
    String title,
    List<String> categories
) {
}
