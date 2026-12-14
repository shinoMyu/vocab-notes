package com.vocabnotes.service;

import com.vocabnotes.dto.KnowledgeNoteRequest;
import com.vocabnotes.dto.KnowledgeNoteResponse;
import com.vocabnotes.entity.KnowledgeNote;
import com.vocabnotes.repository.KnowledgeNoteRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class KnowledgeNoteService {

    private static final ObjectMapper JSON = JsonMapper.builder().build();

    private static final Set<String> NOTE_TYPES =
            Set.of("GRAMMAR", "PROGRAMMING", "GENERAL");

    private final KnowledgeNoteRepository noteRepository;

    public KnowledgeNoteService(
            KnowledgeNoteRepository noteRepository) {
        this.noteRepository = noteRepository;
    }

    // 查詢筆記，可依類型與語言篩選，預設依更新時間新到舊
    @Transactional(readOnly = true)
    public List<KnowledgeNoteResponse> getAll(
            String noteType,
            String language) {

        String type = toFilterNoteType(noteType);
        String lang = trimToNull(language);

        List<KnowledgeNote> notes;

        if (type == null && lang == null) {
            notes = noteRepository.findAllByOrderByUpdatedAtDescIdDesc();
        } else if (type == null) {
            notes = noteRepository
                    .findByLanguageOrderByUpdatedAtDescIdDesc(lang);
        } else if (lang == null) {
            notes = noteRepository
                    .findByNoteTypeOrderByUpdatedAtDescIdDesc(type);
        } else {
            notes = noteRepository
                    .findByNoteTypeAndLanguageOrderByUpdatedAtDescIdDesc(
                            type, lang);
        }

        return notes.stream().map(this::toResponse).toList();
    }

    // 查詢單一筆記
    @Transactional(readOnly = true)
    public KnowledgeNoteResponse getById(Long id) {
        return toResponse(findById(id));
    }

    // 新增筆記，內容直接存 Tiptap 產生的 HTML
    @Transactional
    public KnowledgeNoteResponse create(KnowledgeNoteRequest request) {

        KnowledgeNote note = new KnowledgeNote();

        apply(note, request);

        return toResponse(noteRepository.save(note));
    }

    // 修改筆記
    @Transactional
    public KnowledgeNoteResponse update(
            Long id,
            KnowledgeNoteRequest request) {

        KnowledgeNote note = findById(id);

        apply(note, request);

        return toResponse(noteRepository.save(note));
    }

    // 刪除筆記
    @Transactional
    public void delete(Long id) {

        if (!noteRepository.existsById(id)) {
            throw new RuntimeException("找不到這筆筆記資料");
        }

        noteRepository.deleteById(id);
    }

    private KnowledgeNote findById(Long id) {
        return noteRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("找不到這筆筆記資料"));
    }

    private void apply(KnowledgeNote note, KnowledgeNoteRequest request) {

        note.setNoteType(requireNoteType(request.noteType()));
        note.setLanguage(trimToNull(request.language()));
        note.setTitle(requireText(request.title(), "標題"));
        note.setContent(requireText(request.content(), "內容"));
        note.setCategories(toCategoriesJson(request.categories()));
    }

    // 分類以 JSON 陣列字串儲存，例如 ["前端","後端"]
    private String toCategoriesJson(List<String> categories) {

        if (categories == null) {
            return null;
        }

        List<String> cleaned = categories.stream()
                .filter(item -> item != null && !item.isBlank())
                .map(String::trim)
                .toList();

        if (cleaned.isEmpty()) {
            return null;
        }

        return JSON.writeValueAsString(cleaned);
    }

    private List<String> parseCategories(String json) {

        if (json == null || json.isBlank()) {
            return List.of();
        }

        return JSON.readValue(
                json,
                new TypeReference<List<String>>() {}
        );
    }

    private KnowledgeNoteResponse toResponse(KnowledgeNote note) {
        return new KnowledgeNoteResponse(
                note.getId(),
                note.getNoteType(),
                note.getLanguage(),
                note.getTitle(),
                parseCategories(note.getCategories()),
                note.getContent(),
                note.getCreatedAt(),
                note.getUpdatedAt()
        );
    }

    private String requireNoteType(String value) {

        String type = value == null
                ? null
                : value.trim().toUpperCase(Locale.ROOT);

        if (type == null || !NOTE_TYPES.contains(type)) {
            throw new IllegalArgumentException(
                    "筆記類型必須是 GRAMMAR、PROGRAMMING 或 GENERAL");
        }

        return type;
    }

    // 列表篩選允許不帶類型；有帶就要是合法值
    private String toFilterNoteType(String value) {

        if (value == null || value.isBlank()) {
            return null;
        }

        return requireNoteType(value);
    }

    private String requireText(String value, String label) {

        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(label + "不能是空白");
        }

        return value.trim();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
