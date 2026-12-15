package com.vocabnotes.dto;

import java.time.LocalDateTime;

public record SearchIndexStatus(
        int indexedCount,
        LocalDateTime builtAt
) {
}
