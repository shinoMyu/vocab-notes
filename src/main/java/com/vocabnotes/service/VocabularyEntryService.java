package com.vocabnotes.service;

import com.vocabnotes.dto.*;
import com.vocabnotes.entity.*;
import com.vocabnotes.repository.*;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class VocabularyEntryService {

    private static final ObjectMapper JSON = JsonMapper.builder().build();

    private static final String RELATION_VOCABULARY = "VOCABULARY";
    private static final String RELATION_TRANSLATION = "TRANSLATION";
    private static final String RELATION_RELATED = "RELATED";
    private static final Set<String> SUPPORTED_LANGUAGES = Set.of("en", "ja");

    private record CounterpartPlan(
            boolean explicitList,
            List<VocabularyEntry> targets) {
    }

    private final VocabularyEntryRepository vocabularyRepository;
    private final VocabularyCollocationRepository collocationRepository;
    private final VocabularyExampleRepository exampleRepository;
    private final TagRepository tagRepository;
    private final NoteTagRepository noteTagRepository;
    private final KnowledgeRelationRepository relationRepository;
    private final VocabularySearchService searchService;
    private final RelationRecommendationService recommendationService;
    private final TransactionTemplate transactionTemplate;

    public VocabularyEntryService(
            VocabularyEntryRepository vocabularyRepository,
            VocabularyCollocationRepository collocationRepository,
            VocabularyExampleRepository exampleRepository,
            TagRepository tagRepository,
            NoteTagRepository noteTagRepository,
            KnowledgeRelationRepository relationRepository,
            VocabularySearchService searchService,
            RelationRecommendationService recommendationService,
            PlatformTransactionManager transactionManager) {

        this.vocabularyRepository = vocabularyRepository;
        this.collocationRepository = collocationRepository;
        this.exampleRepository = exampleRepository;
        this.tagRepository = tagRepository;
        this.noteTagRepository = noteTagRepository;
        this.relationRepository = relationRepository;
        this.searchService = searchService;
        this.recommendationService = recommendationService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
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
        Map<Long, List<CounterpartResponse>> counterpartsByEntry =
                loadCounterparts(entries);
        List<Long> entryIds = entries.stream()
                .map(VocabularyEntry::getId)
                .toList();
        Map<Long, List<CollocationResponse>> collocationsByEntry =
                loadCollocations(entryIds);
        Map<Long, List<ExampleResponse>> examplesByEntry =
                loadExamples(entryIds);

        return entries.stream()
                .map(entry -> toResponse(
                        entry,
                        tagsByEntry.getOrDefault(entry.getId(), List.of()),
                        counterpartsByEntry.getOrDefault(
                                entry.getId(), List.of()),
                        collocationsByEntry.getOrDefault(
                                entry.getId(), List.of()),
                        examplesByEntry.getOrDefault(
                                entry.getId(), List.of())
                ))
                .toList();
    }

    // 查詢單一單字
    @Transactional(readOnly = true)
    public VocabularyResponse getById(Long id) {
        VocabularyEntry entry = vocabularyRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "找不到這筆單字資料"));

        return toResponse(
                entry,
                loadTags(id),
                loadCounterparts(List.of(entry)).getOrDefault(id, List.of()));
    }

    // 新增單字
    @Transactional
    public VocabularyResponse create(VocabularyRequest request) {

        VocabularyResponse response = createInternal(request);

        refreshSearchIndexAfterCommit(response.id(), false);

        return response;
    }

    private VocabularyResponse createInternal(VocabularyRequest request) {

        validateRequest(request, null);

        VocabularyEntry entry = new VocabularyEntry();

        updateEntry(entry, request);

        CounterpartPlan plan = planCounterparts(request, request.language());

        if (plan.explicitList()) {
            entry.setRelatedTerm(plan.targets().isEmpty()
                    ? null
                    : plan.targets().get(0).getTerm());
        }

        VocabularyEntry savedEntry = vocabularyRepository.save(entry);

        saveChildren(savedEntry.getId(), request);

        syncCounterparts(savedEntry, plan, null);

        // created_at/updated_at 由資料庫預設值產生，重讀一次才拿得到
        VocabularyEntry refreshed = vocabularyRepository
                .findById(savedEntry.getId())
                .orElse(savedEntry);

        return toResponse(
                refreshed,
                List.of(),
                loadCounterparts(List.of(refreshed))
                        .getOrDefault(savedEntry.getId(), List.of()));
    }

    // 修改單字
    @Transactional
    public VocabularyResponse update(Long id, VocabularyRequest request) {

        VocabularyEntry entry = vocabularyRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "找不到這筆單字資料"));

        validateRequest(request, id);

        String previousTerm = entry.getTerm();

        updateEntry(entry, request);

        CounterpartPlan plan = planCounterparts(request, entry.getLanguage());

        if (plan.explicitList()) {
            entry.setRelatedTerm(plan.targets().isEmpty()
                    ? null
                    : plan.targets().get(0).getTerm());
        }

        VocabularyEntry savedEntry = vocabularyRepository.save(entry);

        // 先刪除原本的常見搭配和例句
        collocationRepository.deleteAllByVocabularyEntryId(id);
        exampleRepository.deleteAllByVocabularyEntryId(id);

        // 再儲存修改後的資料
        saveChildren(id, request);

        syncCounterparts(savedEntry, plan, previousTerm);

        // 釋義可能已變動，先清掉這筆詞條尚未確認的推薦
        relationRepository.deleteUnconfirmedBySource(
                RELATION_VOCABULARY, id, RELATION_VOCABULARY, RELATION_RELATED);

        // updated_at 由資料庫 ON UPDATE 產生，重讀一次才拿得到
        VocabularyEntry refreshed = vocabularyRepository
                .findById(id)
                .orElse(savedEntry);

        VocabularyResponse response = toResponse(
                refreshed,
                loadTags(id),
                loadCounterparts(List.of(refreshed))
                        .getOrDefault(id, List.of()));

        refreshSearchIndexAfterCommit(id, false);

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

                // 每筆獨立交易：中途失敗只回滾該筆，不會留下半寫入的詞條
                transactionTemplate.executeWithoutResult(status ->
                        createInternal(request));
                created++;

            } catch (Exception exception) {
                failed.add(request.term() + "：" + exception.getMessage());
            }
        }

        if (created > 0) {
            searchService.rebuild();
            recommendationService.invalidateVectors();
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

        refreshSearchIndexAfterCommit(id, true);
    }

    // 交易提交後才更新索引，避免 rollback 時索引與資料庫不一致
    private void refreshSearchIndexAfterCommit(Long entryId, boolean removed) {

        Runnable task = () -> {
            if (removed) {
                searchService.removeEntry(entryId);
            } else {
                searchService.updateEntry(entryId);
            }
            recommendationService.invalidateVectors();
        };

        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            task.run();
            return;
        }

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        task.run();
                    }
                });
    }

    // 檢查必填欄位與重複單字，避免無效資料變成 500
    private void validateRequest(VocabularyRequest request, Long currentEntryId) {

        if (request == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "缺少單字資料");
        }

        if (request.language() == null || request.language().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "語言不得為空");
        }

        if (!SUPPORTED_LANGUAGES.contains(request.language())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "語言只支援 en 或 ja");
        }

        if (request.term() == null || request.term().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "單字不得為空");
        }

        String trimmedTerm = request.term().trim();

        if (trimmedTerm.length() > 200) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "單字長度不可超過 200 字");
        }

        if (request.chineseExplanation() == null ||
                request.chineseExplanation().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "中文釋義不得為空");
        }

        VocabularyEntry existing = vocabularyRepository
                .findByLanguageAndTermIgnoreCase(
                        request.language(), trimmedTerm)
                .orElse(null);

        if (existing != null &&
                (currentEntryId == null ||
                        !existing.getId().equals(currentEntryId))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "已有相同的" + languageLabel(request.language()) +
                            "單字：" + existing.getTerm());
        }
    }

    // 更新單字基本資料
    private void updateEntry(
            VocabularyEntry entry,
            VocabularyRequest request) {

        entry.setLanguage(request.language());
        entry.setTerm(request.term().trim());
        entry.setChineseExplanation(request.chineseExplanation());
        entry.setPronunciation(request.pronunciation());

        // ["n.", "v."] 轉成 "n.,v."；null 或空陣列代表清空舊值
        List<String> partOfSpeech = request.partOfSpeech() == null
                ? List.of()
                : request.partOfSpeech().stream()
                        .filter(value -> value != null && !value.isBlank())
                        .map(String::trim)
                        .toList();

        entry.setPartOfSpeech(
                partOfSpeech.isEmpty()
                        ? null
                        : String.join(",", partOfSpeech));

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

    // 解析對應單字：新介面送 counterpartTerms 清單，舊呼叫端送單一 relatedTerm
    private CounterpartPlan planCounterparts(
            VocabularyRequest request,
            String language) {

        boolean explicitList = request.counterpartTerms() != null;
        List<String> terms;

        if (explicitList) {
            terms = request.counterpartTerms().stream()
                    .filter(term -> term != null && !term.isBlank())
                    .map(String::trim)
                    .toList();
        } else {
            String related = request.relatedTerm();
            terms = related == null || related.isBlank()
                    ? List.of()
                    : List.of(related.trim());
        }

        String targetLanguage = oppositeLanguage(language);
        Map<Long, VocabularyEntry> targets = new LinkedHashMap<>();
        List<String> missing = new ArrayList<>();

        for (String term : terms) {
            VocabularyEntry target = vocabularyRepository
                    .findByLanguageAndTermIgnoreCase(targetLanguage, term)
                    .orElse(null);

            if (target == null) {
                if (explicitList && !missing.contains(term)) {
                    missing.add(term);
                }
                continue;
            }

            targets.putIfAbsent(target.getId(), target);
        }

        if (!missing.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "找不到" + languageLabel(targetLanguage) + "對應單字："
                            + String.join("、", missing)
                            + "，請先新增該詞條");
        }

        return new CounterpartPlan(
                explicitList,
                new ArrayList<>(targets.values()));
    }

    // 同步對應單字關聯：一對詞只保留一列 TRANSLATION，改動時只影響與這筆詞條有關的詞對
    private void syncCounterparts(
            VocabularyEntry entry,
            CounterpartPlan plan,
            String previousTerm) {

        Long entryId = entry.getId();
        Set<Long> targetIds = plan.targets().stream()
                .map(VocabularyEntry::getId)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        List<KnowledgeRelation> existing = relationRepository.findVocabularyPairs(
                RELATION_VOCABULARY, RELATION_TRANSLATION, List.of(entryId));

        Map<Long, List<KnowledgeRelation>> existingByNeighbor =
                new LinkedHashMap<>();

        for (KnowledgeRelation relation : existing) {
            Long neighborId = entryId.equals(relation.getSourceId())
                    ? relation.getTargetId()
                    : relation.getSourceId();

            existingByNeighbor
                    .computeIfAbsent(neighborId, key -> new ArrayList<>())
                    .add(relation);
        }

        List<KnowledgeRelation> toDelete = new ArrayList<>();
        Set<Long> removedNeighborIds = new LinkedHashSet<>();

        for (Map.Entry<Long, List<KnowledgeRelation>> item :
                existingByNeighbor.entrySet()) {
            Long neighborId = item.getKey();
            List<KnowledgeRelation> relations = item.getValue();

            if (!targetIds.contains(neighborId)) {
                toDelete.addAll(relations);
                removedNeighborIds.add(neighborId);
                continue;
            }

            // 同一詞對只保留一列，順便清掉舊資料可能同時存在的正反向重複列
            KnowledgeRelation kept = relations.get(0);

            if (!kept.isConfirmed()) {
                kept.setConfirmed(true);
            }

            for (int index = 1; index < relations.size(); index++) {
                toDelete.add(relations.get(index));
            }
        }

        if (!toDelete.isEmpty()) {
            relationRepository.deleteAll(toDelete);
        }

        List<KnowledgeRelation> toCreate = new ArrayList<>();

        for (VocabularyEntry target : plan.targets()) {
            if (existingByNeighbor.containsKey(target.getId())) {
                continue;
            }

            KnowledgeRelation relation = new KnowledgeRelation();

            relation.setSourceType(RELATION_VOCABULARY);
            relation.setSourceId(Math.min(entryId, target.getId()));
            relation.setTargetType(RELATION_VOCABULARY);
            relation.setTargetId(Math.max(entryId, target.getId()));
            relation.setRelationType(RELATION_TRANSLATION);
            relation.setConfirmed(true);

            toCreate.add(relation);
        }

        if (!toCreate.isEmpty()) {
            relationRepository.saveAll(toCreate);
        }

        boolean renamed = previousTerm != null &&
                !previousTerm.equals(entry.getTerm());

        if (!removedNeighborIds.isEmpty() || renamed) {
            relationRepository.flush();
            repairRelatedTerms(
                    entry, previousTerm, targetIds, removedNeighborIds);
        }
    }

    // 修正其他詞條過期的 related_term；有 TRANSLATION 關聯時它只是舊版鏡像欄位
    private void repairRelatedTerms(
            VocabularyEntry entry,
            String previousTerm,
            Set<Long> currentTargetIds,
            Set<Long> removedNeighborIds) {

        Set<Long> affectedIds = new LinkedHashSet<>(removedNeighborIds);

        if (previousTerm != null &&
                !previousTerm.equals(entry.getTerm())) {
            affectedIds.addAll(currentTargetIds);
        }

        for (Long neighborId : affectedIds) {
            VocabularyEntry neighbor = vocabularyRepository
                    .findById(neighborId)
                    .orElse(null);

            if (neighbor == null) {
                continue;
            }

            String relatedTerm = neighbor.getRelatedTerm();

            if (relatedTerm == null || relatedTerm.isBlank()) {
                continue;
            }

            boolean mirrorsEntry =
                    (previousTerm != null &&
                            relatedTerm.trim().equalsIgnoreCase(
                                    previousTerm.trim())) ||
                    relatedTerm.trim().equalsIgnoreCase(
                            entry.getTerm().trim());

            if (!mirrorsEntry) {
                continue;
            }

            neighbor.setRelatedTerm(
                    currentTargetIds.contains(neighborId)
                            ? entry.getTerm()
                            : findPrimaryCounterpartTerm(neighborId));

            vocabularyRepository.save(neighbor);
        }
    }

    private String findPrimaryCounterpartTerm(Long entryId) {
        List<KnowledgeRelation> pairs = relationRepository.findVocabularyPairs(
                RELATION_VOCABULARY, RELATION_TRANSLATION, List.of(entryId));

        if (pairs.isEmpty()) {
            return null;
        }

        Set<Long> neighborIds = pairs.stream()
                .map(relation -> entryId.equals(relation.getSourceId())
                        ? relation.getTargetId()
                        : relation.getSourceId())
                .collect(Collectors.toSet());

        Map<Long, VocabularyEntry> entriesById = vocabularyRepository
                .findAllById(neighborIds)
                .stream()
                .collect(Collectors.toMap(
                        VocabularyEntry::getId, Function.identity()));

        for (KnowledgeRelation relation : pairs) {
            Long neighborId = entryId.equals(relation.getSourceId())
                    ? relation.getTargetId()
                    : relation.getSourceId();
            VocabularyEntry neighbor = entriesById.get(neighborId);

            if (neighbor != null) {
                return neighbor.getTerm();
            }
        }

        return null;
    }

    // 讀取對應單字：TRANSLATION 關聯雙向合併，尚未搬遷的 related_term 當備援
    private Map<Long, List<CounterpartResponse>> loadCounterparts(
            Collection<VocabularyEntry> entries) {

        if (entries.isEmpty()) {
            return Map.of();
        }

        List<Long> entryIds = entries.stream()
                .map(VocabularyEntry::getId)
                .distinct()
                .toList();
        Set<Long> entryIdSet = new HashSet<>(entryIds);

        List<KnowledgeRelation> relations =
                relationRepository.findVocabularyPairs(
                        RELATION_VOCABULARY,
                        RELATION_TRANSLATION,
                        entryIds);

        Set<Long> relatedIds = new HashSet<>(entryIds);

        for (KnowledgeRelation relation : relations) {
            relatedIds.add(relation.getSourceId());
            relatedIds.add(relation.getTargetId());
        }

        Map<Long, VocabularyEntry> entriesById = vocabularyRepository
                .findAllById(relatedIds)
                .stream()
                .collect(Collectors.toMap(
                        VocabularyEntry::getId,
                        Function.identity()));

        Map<Long, LinkedHashMap<Long, CounterpartResponse>> byEntryId =
                new HashMap<>();

        for (KnowledgeRelation relation : relations) {
            VocabularyEntry source = entriesById.get(relation.getSourceId());
            VocabularyEntry target = entriesById.get(relation.getTargetId());

            if (source == null || target == null) {
                continue;
            }

            if (entryIdSet.contains(source.getId())) {
                byEntryId
                        .computeIfAbsent(
                                source.getId(),
                                key -> new LinkedHashMap<>())
                        .putIfAbsent(target.getId(), toCounterpart(target));
            }

            if (entryIdSet.contains(target.getId())) {
                byEntryId
                        .computeIfAbsent(
                                target.getId(),
                                key -> new LinkedHashMap<>())
                        .putIfAbsent(source.getId(), toCounterpart(source));
            }
        }

        List<VocabularyEntry> legacyEntries = new ArrayList<>();
        Map<String, Set<String>> lowerTermsByLanguage = new HashMap<>();

        for (VocabularyEntry entry : entries) {
            String relatedTerm = entry.getRelatedTerm();

            if (relatedTerm == null || relatedTerm.isBlank()) {
                continue;
            }

            // 已有 TRANSLATION 關聯時 related_term 只是舊版鏡像欄位，
            // 不再用它補充對應單字，避免過期資料又顯示成對應詞
            if (byEntryId.containsKey(entry.getId())) {
                continue;
            }

            legacyEntries.add(entry);
            lowerTermsByLanguage
                    .computeIfAbsent(
                            oppositeLanguage(entry.getLanguage()),
                            language -> new HashSet<>())
                    .add(relatedTerm.trim().toLowerCase(Locale.ROOT));
        }

        // 只查需要的詞彙，不再把整個目標語言表載進來
        Map<String, Map<String, VocabularyEntry>> targetsByLanguageTerm =
                new HashMap<>();

        for (Map.Entry<String, Set<String>> item :
                lowerTermsByLanguage.entrySet()) {
            targetsByLanguageTerm.put(
                    item.getKey(),
                    vocabularyRepository
                            .findByLanguageAndLowerTerms(
                                    item.getKey(), item.getValue())
                            .stream()
                            .collect(Collectors.toMap(
                                    target -> target.getTerm().toLowerCase(
                                            Locale.ROOT),
                                    Function.identity(),
                                    (first, second) -> first)));
        }

        for (VocabularyEntry entry : legacyEntries) {
            String relatedTerm = entry.getRelatedTerm().trim();
            String targetLanguage = oppositeLanguage(entry.getLanguage());
            VocabularyEntry target = targetsByLanguageTerm
                    .getOrDefault(targetLanguage, Map.of())
                    .get(relatedTerm.toLowerCase(Locale.ROOT));

            if (target == null) {
                byEntryId
                        .computeIfAbsent(
                                entry.getId(),
                                key -> new LinkedHashMap<>())
                        .putIfAbsent(
                                -1L,
                                new CounterpartResponse(
                                        null, relatedTerm, targetLanguage));
                continue;
            }

            Map<Long, CounterpartResponse> current =
                    byEntryId.get(entry.getId());

            if (current != null && current.containsKey(target.getId())) {
                continue;
            }

            byEntryId
                    .computeIfAbsent(entry.getId(), key -> new LinkedHashMap<>())
                    .putIfAbsent(target.getId(), toCounterpart(target));
        }

        Map<Long, List<CounterpartResponse>> result = new HashMap<>();

        for (Map.Entry<Long, LinkedHashMap<Long, CounterpartResponse>> item :
                byEntryId.entrySet()) {
            result.put(item.getKey(), new ArrayList<>(item.getValue().values()));
        }

        return result;
    }

    private CounterpartResponse toCounterpart(VocabularyEntry entry) {
        return new CounterpartResponse(
                entry.getId(), entry.getTerm(), entry.getLanguage());
    }

    private String oppositeLanguage(String language) {
        return "ja".equals(language) ? "en" : "ja";
    }

    private String languageLabel(String language) {
        return "ja".equals(language) ? "日文" : "英文";
    }

    // Entity 轉換成前端需要的 Response
    private VocabularyResponse toResponse(
            VocabularyEntry entry,
            List<TagResponse> tags,
            List<CounterpartResponse> counterparts) {

        List<CollocationResponse> collocations =
                collocationRepository
                        .findByVocabularyEntryIdOrderBySortOrderAsc(entry.getId())
                        .stream()
                        .map(this::toCollocationResponse)
                        .toList();

        List<ExampleResponse> examples =
                exampleRepository
                        .findByVocabularyEntryIdOrderBySortOrderAsc(entry.getId())
                        .stream()
                        .map(this::toExampleResponse)
                        .toList();

        return toResponse(entry, tags, counterparts, collocations, examples);
    }

    private VocabularyResponse toResponse(
            VocabularyEntry entry,
            List<TagResponse> tags,
            List<CounterpartResponse> counterparts,
            List<CollocationResponse> collocations,
            List<ExampleResponse> examples) {

        List<String> partOfSpeech =
                entry.getPartOfSpeech() == null ||
                entry.getPartOfSpeech().isBlank()
                ? List.of()
                : List.of(entry.getPartOfSpeech().split(","));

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
                counterparts,
                parseInflections(entry.getInflections()),
                collocations,
                examples,
                tags,
                entry.getCreatedAt(),
                entry.getUpdatedAt()
        );
    }

    // 一次查詢多個單字的常見搭配，避免列表頁逐筆查詢
    private Map<Long, List<CollocationResponse>> loadCollocations(
            Collection<Long> entryIds) {

        if (entryIds.isEmpty()) {
            return Map.of();
        }

        return collocationRepository
                .findByVocabularyEntryIdInOrderByVocabularyEntryIdAscSortOrderAsc(
                        entryIds)
                .stream()
                .collect(Collectors.groupingBy(
                        VocabularyCollocation::getVocabularyEntryId,
                        HashMap::new,
                        Collectors.mapping(
                                this::toCollocationResponse,
                                Collectors.toList())));
    }

    // 一次查詢多個單字的例句，避免列表頁逐筆查詢
    private Map<Long, List<ExampleResponse>> loadExamples(
            Collection<Long> entryIds) {

        if (entryIds.isEmpty()) {
            return Map.of();
        }

        return exampleRepository
                .findByVocabularyEntryIdInOrderByVocabularyEntryIdAscSortOrderAsc(
                        entryIds)
                .stream()
                .collect(Collectors.groupingBy(
                        VocabularyExample::getVocabularyEntryId,
                        HashMap::new,
                        Collectors.mapping(
                                this::toExampleResponse,
                                Collectors.toList())));
    }

    private CollocationResponse toCollocationResponse(
            VocabularyCollocation item) {

        return new CollocationResponse(
                item.getId(),
                item.getPhrase(),
                item.getExplanation()
        );
    }

    private ExampleResponse toExampleResponse(VocabularyExample item) {

        return new ExampleResponse(
                item.getId(),
                item.getSentence(),
                item.getTranslation()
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
