package com.vocabnotes.service;

import com.vocabnotes.dto.*;
import com.vocabnotes.entity.*;
import com.vocabnotes.repository.*;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class VocabularyEntryService {

    private static final ObjectMapper JSON = JsonMapper.builder().build();

    private final VocabularyEntryRepository vocabularyRepository;
    private final VocabularyCollocationRepository collocationRepository;
    private final VocabularyExampleRepository exampleRepository;
    private final TagRepository tagRepository;
    private final NoteTagRepository noteTagRepository;
    private final KnowledgeRelationRepository relationRepository;
    private final VocabularySearchService searchService;

    public VocabularyEntryService(
            VocabularyEntryRepository vocabularyRepository,
            VocabularyCollocationRepository collocationRepository,
            VocabularyExampleRepository exampleRepository,
            TagRepository tagRepository,
            NoteTagRepository noteTagRepository,
            KnowledgeRelationRepository relationRepository,
            VocabularySearchService searchService) {

        this.vocabularyRepository = vocabularyRepository;
        this.collocationRepository = collocationRepository;
        this.exampleRepository = exampleRepository;
        this.tagRepository = tagRepository;
        this.noteTagRepository = noteTagRepository;
        this.relationRepository = relationRepository;
        this.searchService = searchService;
    }

    // 查詢單字，可依語言篩選
    @Transactional(readOnly = true)
    public List<VocabularyResponse> getAll(String language) {

        List<VocabularyEntry> entries =
                language == null || language.isBlank()
                        ? vocabularyRepository.findAll()
                        : vocabularyRepository.findByLanguage(language);

        Map<Long, List<TagResponse>> tagsByEntry = loadTags(
                entries.stream().map(VocabularyEntry::getId).toList()
        );

        return entries.stream()
                .map(entry -> toResponse(
                        entry,
                        tagsByEntry.getOrDefault(entry.getId(), List.of())
                ))
                .toList();
    }

    // 查詢單一單字
    @Transactional(readOnly = true)
    public VocabularyResponse getById(Long id) {
        VocabularyEntry entry = vocabularyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("找不到這筆單字資料"));

        return toResponse(entry, loadTags(id));
    }

    // 新增單字
    @Transactional
    public VocabularyResponse create(VocabularyRequest request) {

        VocabularyResponse response = createInternal(request);

        rebuildSearchIndexAfterCommit();

        return response;
    }

    private VocabularyResponse createInternal(VocabularyRequest request) {

        VocabularyEntry entry = new VocabularyEntry();

        updateEntry(entry, request);

        VocabularyEntry savedEntry = vocabularyRepository.save(entry);

        saveChildren(savedEntry.getId(), request);

        return toResponse(savedEntry, List.of());
    }

    // 修改單字
    @Transactional
    public VocabularyResponse update(Long id, VocabularyRequest request) {

        VocabularyEntry entry = vocabularyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("找不到這筆單字資料"));

        updateEntry(entry, request);

        VocabularyEntry savedEntry = vocabularyRepository.save(entry);

        // 先刪除原本的常見搭配和例句
        collocationRepository.deleteAllByVocabularyEntryId(id);
        exampleRepository.deleteAllByVocabularyEntryId(id);

        // 再儲存修改後的資料
        saveChildren(id, request);

        VocabularyResponse response = toResponse(savedEntry, loadTags(id));

        rebuildSearchIndexAfterCommit();

        return response;
    }

    // 批次新增：重複的單字跳過，單筆失敗不影響其他資料
    public VocabularyBatchResponse batchCreate(List<VocabularyRequest> requests) {

        int created = 0;
        List<String> skipped = new ArrayList<>();
        List<String> failed = new ArrayList<>();

        for (VocabularyRequest request : requests) {

            try {
                if (request.term() == null || request.term().isBlank()) {
                    failed.add("（空白單字）");
                    continue;
                }

                if (vocabularyRepository.existsByLanguageAndTerm(
                        request.language(), request.term())) {
                    skipped.add(request.term());
                    continue;
                }

                createInternal(request);
                created++;

            } catch (Exception exception) {
                failed.add(request.term() + "：" + exception.getMessage());
            }
        }

        if (created > 0) {
            searchService.rebuild();
        }

        return new VocabularyBatchResponse(created, skipped, failed);
    }

    // 刪除單字
    @Transactional
    public void delete(Long id) {

        if (!vocabularyRepository.existsById(id)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "找不到這筆單字資料");
        }

        relationRepository.deleteBySource("VOCABULARY", id);
        relationRepository.deleteByTarget("VOCABULARY", id);
        vocabularyRepository.deleteById(id);

        rebuildSearchIndexAfterCommit();
    }

    // 交易提交後才重建索引，避免 rollback 時索引與資料庫不一致
    private void rebuildSearchIndexAfterCommit() {

        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            searchService.rebuild();
            return;
        }

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        searchService.rebuild();
                    }
                });
    }

    // 更新單字基本資料
    private void updateEntry(
            VocabularyEntry entry,
            VocabularyRequest request) {

        entry.setLanguage(request.language());
        entry.setTerm(request.term());
        entry.setChineseExplanation(request.chineseExplanation());
        entry.setPronunciation(request.pronunciation());

        // ["n.", "v."] 轉成 "n.,v."
        if (request.partOfSpeech() != null) {
            entry.setPartOfSpeech(
                    String.join(",", request.partOfSpeech())
            );
        }

        entry.setFrequencyRating(
                toFrequencyRating(request.frequencyRating())
        );

        entry.setEtymology(request.etymology());
        entry.setUsageNotes(request.usageNotes());
        entry.setKatakana(
                request.katakana() == null || request.katakana().isBlank()
                        ? null
                        : request.katakana().trim()
        );
        entry.setRelatedTerm(
                request.relatedTerm() == null || request.relatedTerm().isBlank()
                        ? null
                        : request.relatedTerm().trim()
        );
        entry.setInflections(toInflectionsJson(request.inflections()));
    }

    // 空白欄位不儲存，讓詳情只顯示有值的詞形
    private String toInflectionsJson(List<InflectionRequest> inflections) {

        if (inflections == null) {
            return null;
        }

        List<InflectionRequest> cleaned = inflections.stream()
                .filter(item ->
                        item.label() != null && !item.label().isBlank() &&
                        item.value() != null && !item.value().isBlank()
                )
                .map(item -> new InflectionRequest(
                        item.label().trim(),
                        item.value().trim()
                ))
                .toList();

        if (cleaned.isEmpty()) {
            return null;
        }

        return JSON.writeValueAsString(cleaned);
    }

    private List<InflectionResponse> parseInflections(String json) {

        if (json == null || json.isBlank()) {
            return List.of();
        }

        return JSON.readValue(
                json,
                new TypeReference<List<InflectionResponse>>() {}
        );
    }

    // 儲存常見搭配與例句
    private void saveChildren(Long entryId, VocabularyRequest request) {

        if (request.collocations() != null) {
            for (int i = 0; i < request.collocations().size(); i++) {

                CollocationRequest item = request.collocations().get(i);

                VocabularyCollocation collocation =
                        new VocabularyCollocation();

                collocation.setVocabularyEntryId(entryId);
                collocation.setPhrase(item.phrase());
                collocation.setExplanation(item.explanation());
                collocation.setSortOrder(i);

                collocationRepository.save(collocation);
            }
        }

        if (request.examples() != null) {
            for (int i = 0; i < request.examples().size(); i++) {

                ExampleRequest item = request.examples().get(i);

                VocabularyExample example =
                        new VocabularyExample();

                example.setVocabularyEntryId(entryId);
                example.setSentence(item.sentence());
                example.setTranslation(item.translation());
                example.setSortOrder(i);

                exampleRepository.save(example);
            }
        }
    }

    // Entity 轉換成前端需要的 Response
    private VocabularyResponse toResponse(
            VocabularyEntry entry,
            List<TagResponse> tags) {

        List<String> partOfSpeech =
                entry.getPartOfSpeech() == null ||
                entry.getPartOfSpeech().isBlank()
                ? List.of()
                : List.of(entry.getPartOfSpeech().split(","));

        List<CollocationResponse> collocations =
                collocationRepository
                        .findByVocabularyEntryIdOrderBySortOrderAsc(entry.getId())
                        .stream()
                        .map(item -> new CollocationResponse(
                                item.getId(),
                                item.getPhrase(),
                                item.getExplanation()
                        ))
                        .toList();

        List<ExampleResponse> examples =
                exampleRepository
                        .findByVocabularyEntryIdOrderBySortOrderAsc(entry.getId())
                        .stream()
                        .map(item -> new ExampleResponse(
                                item.getId(),
                                item.getSentence(),
                                item.getTranslation()
                        ))
                        .toList();

        return new VocabularyResponse(
                entry.getId(),
                entry.getLanguage(),
                entry.getTerm(),
                entry.getChineseExplanation(),
                entry.getPronunciation(),
                partOfSpeech,
                entry.getFrequencyRating() == null
                        ? null
                        : entry.getFrequencyRating().intValue(),
                entry.getEtymology(),
                entry.getUsageNotes(),
                entry.getKatakana(),
                entry.getRelatedTerm(),
                parseInflections(entry.getInflections()),
                collocations,
                examples,
                tags
        );
    }

    private List<TagResponse> loadTags(Long entryId) {
        return loadTags(List.of(entryId))
                .getOrDefault(entryId, List.of());
    }

    // 一次查詢多個單字的標籤，避免列表頁逐筆查詢
    private Map<Long, List<TagResponse>> loadTags(
            Collection<Long> entryIds) {

        if (entryIds.isEmpty()) {
            return Map.of();
        }

        List<NoteTag> links =
                noteTagRepository.findByVocabularyEntryIdIn(entryIds);

        if (links.isEmpty()) {
            return Map.of();
        }

        Map<Long, Tag> tagsById = tagRepository
                .findAllById(links.stream()
                        .map(NoteTag::getTagId)
                        .distinct()
                        .toList())
                .stream()
                .collect(Collectors.toMap(
                        Tag::getId, Function.identity()
                ));

        return links.stream()
                .filter(link -> tagsById.containsKey(link.getTagId()))
                .sorted(Comparator.comparing(
                        link -> tagsById.get(link.getTagId()).getName()
                ))
                .collect(Collectors.groupingBy(
                        NoteTag::getVocabularyEntryId,
                        LinkedHashMap::new,
                        Collectors.mapping(
                                link -> TagResponse.from(
                                        tagsById.get(link.getTagId())
                                ),
                                Collectors.toList()
                        )
                ));
    }

    // 頻度直接存 1–10，範圍由資料庫 CHECK 與這裡一起把關
    private Byte toFrequencyRating(Integer rating) {

        if (rating == null) {
            return null;
        }

        if (rating < 1 || rating > 10) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "頻度必須介於 1 到 10");
        }

        return rating.byteValue();
    }
}
