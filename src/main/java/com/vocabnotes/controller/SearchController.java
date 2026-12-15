package com.vocabnotes.controller;

import com.vocabnotes.dto.SearchIndexStatus;
import com.vocabnotes.dto.SearchResponse;
import com.vocabnotes.service.VocabularySearchService;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/search")
@CrossOrigin(originPatterns = "http://localhost:*")
public class SearchController {

    private final VocabularySearchService searchService;

    public SearchController(VocabularySearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping
    public SearchResponse search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String language,
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String mode) {

        return searchService.search(q, language, limit, mode);
    }

    @PostMapping("/reindex")
    public SearchIndexStatus reindex() {
        return searchService.rebuild();
    }
}
