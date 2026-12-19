package com.vocabnotes.service;

import com.vocabnotes.constant.JsonSupport;
import com.vocabnotes.constant.NoteCategories;
import com.vocabnotes.dto.KnowledgeNoteRequest;
import com.vocabnotes.dto.KnowledgeNoteResponse;
import com.vocabnotes.dto.NoteReferenceResponse;
import com.vocabnotes.dto.RelatedVocabularyResponse;
import com.vocabnotes.entity.KnowledgeNote;
import com.vocabnotes.entity.KnowledgeRelation;
import com.vocabnotes.entity.VocabularyEntry;
import com.vocabnotes.repository.KnowledgeNoteRepository;
import com.vocabnotes.repository.KnowledgeRelationRepository;
import com.vocabnotes.repository.VocabularyEntryRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.type.TypeReference;

import static com.vocabnotes.constant.RelationTypes.*;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class KnowledgeNoteService {

    private static final Set<String> NOTE_TYPES =
            Set.of("GRAMMAR", "PROGRAMMING", "GENERAL");

    private final KnowledgeNoteRepository noteRepository;
    private final KnowledgeRelationRepository relationRepository;
    private final VocabularyEntryRepository vocabularyRepository;
    private final VocabularySearchService searchService;

    public KnowledgeNoteService(
            KnowledgeNoteRepository noteRepository,
            KnowledgeRelationRepository relationRepository,
            VocabularyEntryRepository vocabularyRepository,
            VocabularySearchService searchService) {

        this.noteRepository = noteRepository;
        this.relationRepository = relationRepository;
        this.vocabularyRepository = vocabularyRepository;
        this.searchService = searchService;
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

        Map<Long, List<RelatedVocabularyResponse>> relatedByNote =
                loadRelatedVocabulary(
                        notes.stream().map(KnowledgeNote::getId).toList());

        return notes.stream()
                .map(note -> toResponse(
                        note,
                        relatedByNote.getOrDefault(note.getId(), List.of())
                ))
                .toList();
    }

    // 查詢單一筆記
    @Transactional(readOnly = true)
    public KnowledgeNoteResponse getById(Long id) {
        return toResponse(findById(id));
    }

    // 查詢引用了某個單字的筆記（由 vocabulary 端反向查）
    @Transactional(readOnly = true)
    public List<NoteReferenceResponse> getByVocabulary(Long vocabularyId) {

        if (!vocabularyRepository.existsById(vocabularyId)) {
            throw ServiceErrors.vocabularyNotFound();
        }

        List<KnowledgeRelation> relations = relationRepository
                .findByTargetTypeAndTargetIdAndSourceTypeAndRelationTypeOrderByIdDesc(
                        VOCABULARY,
                        vocabularyId,
                        NOTE,
                        REFERENCES);

        if (relations.isEmpty()) {
            return List.of();
        }

        List<Long> noteIds = relations.stream()
                .map(KnowledgeRelation::getSourceId)
                .toList();

        Map<Long, KnowledgeNote> notesById = noteRepository
                .findAllById(noteIds)
                .stream()
                .collect(Collectors.toMap(KnowledgeNote::getId,
                        Function.identity()));

        List<NoteReferenceResponse> result = new ArrayList<>();

        for (Long noteId : noteIds) {
            KnowledgeNote note = notesById.get(noteId);

            if (note == null) {
                continue;
            }

            result.add(new NoteReferenceResponse(
                    note.getId(),
                    note.getNoteType(),
                    note.getLanguage(),
                    note.getTitle(),
                    parseCategories(note.getCategories())
            ));
        }

        return result;
    }

    // 新增筆記，內容直接存 Tiptap 產生的 HTML
    @Transactional
    public KnowledgeNoteResponse create(KnowledgeNoteRequest request) {

        KnowledgeNote note = new KnowledgeNote();

        apply(note, request);

        KnowledgeNote saved = noteRepository.save(note);

        replaceRelations(saved.getId(), request.relatedVocabularyIds());

        refreshSearchIndexAfterCommit(saved.getId(), false);

        return toResponse(saved);
    }

    // 修改筆記
    @Transactional
    public KnowledgeNoteResponse update(
            Long id,
            KnowledgeNoteRequest request) {

        KnowledgeNote note = findById(id);

        apply(note, request);

        KnowledgeNote saved = noteRepository.save(note);

        replaceRelations(saved.getId(), request.relatedVocabularyIds());

        refreshSearchIndexAfterCommit(saved.getId(), false);

        return toResponse(saved);
    }

    // 刪除筆記，順便清掉它在知識關聯裡的紀錄
    @Transactional
    public void delete(Long id) {

        if (!noteRepository.existsById(id)) {
            throw ServiceErrors.noteNotFound();
        }

        relationRepository.deleteBySource(NOTE, id);
        relationRepository.deleteByTarget(NOTE, id);
        noteRepository.deleteById(id);

        refreshSearchIndexAfterCommit(id, true);
    }

    private void refreshSearchIndexAfterCommit(Long noteId, boolean removed) {

        AfterCommit.run(() -> {
            if (removed) {
                searchService.removeNote(noteId);
            } else {
                searchService.updateNote(noteId);
            }
        });
    }

    private KnowledgeNote findById(Long id) {
        return noteRepository.findById(id)
                .orElseThrow(ServiceErrors::noteNotFound);
    }

    private void apply(KnowledgeNote note, KnowledgeNoteRequest request) {

        String noteType = requireNoteType(request.noteType());

        note.setNoteType(noteType);
        note.setLanguage(trimToNull(request.language()));
        note.setTitle(requireText(request.title(), "標題"));
        // 一般筆記允許先留空內容，等其他類型有需要再收緊
        note.setContent(trimToEmpty(request.content()));
        note.setCategories(toCategoriesJson(noteType, request.categories()));
        note.setParentId(resolveParentId(note.getId(), noteType, request.parentId()));
    }

    // 只支援兩層：頂層（總覽）→ 子頁，子頁底下不能再放筆記
    private Long resolveParentId(Long noteId, String noteType, Long parentId) {

        if (parentId == null) {
            return null;
        }

        if (parentId.equals(noteId)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "筆記不能將自己設為上層筆記");
        }

        KnowledgeNote parent = noteRepository.findById(parentId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "找不到指定的上層筆記"));

        if (!noteType.equals(parent.getNoteType())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "上層筆記必須與目前筆記類型相同");
        }

        if (parent.getParentId() != null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "只支援兩層筆記，上層筆記本身不能再有上層");
        }

        if (noteId != null && noteRepository.existsByParentId(noteId)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "這篇筆記底下已有子筆記，不能再設為其他筆記的下層");
        }

        return parentId;
    }

    // relatedVocabularyIds 為 null 表示不更動既有的關聯；空陣列則清空
    private void replaceRelations(Long noteId, List<Long> vocabularyIds) {

        if (vocabularyIds == null) {
            return;
        }

        List<Long> uniqueIds = new ArrayList<>(
                new LinkedHashSet<>(vocabularyIds));

        uniqueIds.removeIf(id -> id == null);

        Set<Long> existingIds = vocabularyRepository
                .findAllById(uniqueIds)
                .stream()
                .map(VocabularyEntry::getId)
                .collect(Collectors.toSet());

        for (Long vocabularyId : uniqueIds) {
            if (!existingIds.contains(vocabularyId)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "找不到要連結的單字資料：" + vocabularyId);
            }
        }

        relationRepository.deleteBySourceAndTarget(
                NOTE,
                noteId,
                VOCABULARY,
                REFERENCES);

        List<KnowledgeRelation> relations = uniqueIds.stream()
                .map(vocabularyId -> {
                    KnowledgeRelation relation = new KnowledgeRelation();

                    relation.setSourceType(NOTE);
                    relation.setSourceId(noteId);
                    relation.setTargetType(VOCABULARY);
                    relation.setTargetId(vocabularyId);
                    relation.setRelationType(REFERENCES);
                    relation.setConfirmed(true);

                    return relation;
                })
                .toList();

        relationRepository.saveAll(relations);
    }

    // 分類以 JSON 陣列字串儲存，例如 ["前端","後端"]
    private String toCategoriesJson(String noteType, List<String> categories) {

        if (categories == null) {
            return null;
        }

        List<String> cleaned = categories.stream()
                .filter(item -> item != null && !item.isBlank())
                .map(String::trim)
                .toList();

        Set<String> allowed = NoteCategories.allowedFor(noteType);

        for (String category : cleaned) {
            if (!allowed.contains(category)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "不支援的筆記分類：" + category);
            }
        }

        if (cleaned.isEmpty()) {
            return null;
        }

        return JsonSupport.MAPPER.writeValueAsString(cleaned);
    }

    private List<String> parseCategories(String json) {

        if (json == null || json.isBlank()) {
            return List.of();
        }

        return JsonSupport.MAPPER.readValue(
                json,
                new TypeReference<List<String>>() {}
        );
    }

    private KnowledgeNoteResponse toResponse(KnowledgeNote note) {
        return toResponse(
                note,
                loadRelatedVocabulary(List.of(note.getId()))
                        .getOrDefault(note.getId(), List.of())
        );
    }

    private KnowledgeNoteResponse toResponse(
            KnowledgeNote note,
            List<RelatedVocabularyResponse> relatedVocabulary) {
        return new KnowledgeNoteResponse(
                note.getId(),
                note.getNoteType(),
                note.getLanguage(),
                note.getTitle(),
                parseCategories(note.getCategories()),
                note.getParentId(),
                note.getContent(),
                relatedVocabulary,
                note.getCreatedAt(),
                note.getUpdatedAt()
        );
    }

    // 一次查詢多篇筆記的關聯單字，避免列表頁逐篇查詢
    private Map<Long, List<RelatedVocabularyResponse>> loadRelatedVocabulary(
            Collection<Long> noteIds) {

        if (noteIds.isEmpty()) {
            return Map.of();
        }

        List<KnowledgeRelation> relations = relationRepository
                .findBySourceTypeAndSourceIdInAndTargetTypeAndRelationTypeOrderByIdAsc(
                        NOTE,
                        noteIds,
                        VOCABULARY,
                        REFERENCES);

        if (relations.isEmpty()) {
            return Map.of();
        }

        List<Long> vocabularyIds = relations.stream()
                .map(KnowledgeRelation::getTargetId)
                .distinct()
                .toList();

        Map<Long, VocabularyEntry> entriesById = vocabularyRepository
                .findAllById(vocabularyIds)
                .stream()
                .collect(Collectors.toMap(VocabularyEntry::getId,
                        Function.identity()));

        Map<Long, List<RelatedVocabularyResponse>> result =
                new LinkedHashMap<>();

        for (KnowledgeRelation relation : relations) {
            VocabularyEntry entry = entriesById.get(relation.getTargetId());

            if (entry == null) {
                continue;
            }

            result.computeIfAbsent(
                    relation.getSourceId(),
                    key -> new ArrayList<>()
            ).add(new RelatedVocabularyResponse(
                    entry.getId(),
                    entry.getTerm(),
                    entry.getLanguage()
            ));
        }

        return result;
    }

    private String requireNoteType(String value) {

        String type = value == null
                ? null
                : value.trim().toUpperCase(Locale.ROOT);

        if (type == null || !NOTE_TYPES.contains(type)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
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
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, label + "不能是空白");
        }

        return value.trim();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }
}
