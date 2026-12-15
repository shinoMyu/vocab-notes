package com.vocabnotes.controller;

import com.vocabnotes.dto.KnowledgeNoteRequest;
import com.vocabnotes.dto.KnowledgeNoteResponse;
import com.vocabnotes.dto.NoteReferenceResponse;
import com.vocabnotes.service.KnowledgeNoteService;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/notes")
@CrossOrigin(originPatterns = "http://localhost:*")
public class KnowledgeNoteController {

    private final KnowledgeNoteService noteService;

    public KnowledgeNoteController(KnowledgeNoteService noteService) {
        this.noteService = noteService;
    }

    // 查詢筆記，可依類型與語言篩選
    @GetMapping
    public List<KnowledgeNoteResponse> getAll(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String language) {
        return noteService.getAll(type, language);
    }

    // 查詢單一筆記
    @GetMapping("/{id}")
    public KnowledgeNoteResponse getById(@PathVariable Long id) {
        return noteService.getById(id);
    }

    // 反向查詢：有哪些筆記引用了這個單字
    @GetMapping("/by-vocabulary/{vocabularyId}")
    public List<NoteReferenceResponse> getByVocabulary(
            @PathVariable Long vocabularyId) {
        return noteService.getByVocabulary(vocabularyId);
    }

    // 新增筆記
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public KnowledgeNoteResponse create(
            @RequestBody KnowledgeNoteRequest request) {
        return noteService.create(request);
    }

    // 修改筆記
    @PutMapping("/{id}")
    public KnowledgeNoteResponse update(
            @PathVariable Long id,
            @RequestBody KnowledgeNoteRequest request) {
        return noteService.update(id, request);
    }

    // 刪除筆記
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        noteService.delete(id);
    }
}
