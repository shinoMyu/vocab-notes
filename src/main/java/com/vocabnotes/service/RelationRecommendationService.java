package com.vocabnotes.service;

import com.vocabnotes.dto.RelationRecommendationResponse;
import com.vocabnotes.dto.RelationRecommendationSummary;
import com.vocabnotes.entity.KnowledgeRelation;
import com.vocabnotes.entity.VocabularyEntry;
import com.vocabnotes.repository.KnowledgeRelationRepository;
import com.vocabnotes.repository.VocabularyEntryRepository;
import com.vocabnotes.search.StubExplanation;
import com.vocabnotes.search.TextTokenizer;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 跨語言關聯推薦。以中文釋義作為跨語言樞軸 [6][7][14]，將詞條釋義
 * 轉成 TF-IDF 向量後計算英日詞條對的餘弦相似度（詞項權重參考
 * Salton &amp; Buckley (1988) [11]，向量空間與相似度見 Manning et al. [12] 第 6 章）。
 * 中文詞項採用相鄰兩字的 bigram，避免繁體短釋義被分詞器拆成單字後
 * 因單字重疊而誤配。候選先以 RELATED、is_confirmed=false 寫入
 * knowledge_relation，使用者確認後才固化為正式關聯。
 */
@Service
public class RelationRecommendationService {

    private static final String RELATION_VOCABULARY = "VOCABULARY";
    private static final String RELATION_TRANSLATION = "TRANSLATION";
    private static final String RELATION_RELATED = "RELATED";

    private static final double SIMILARITY_THRESHOLD = 0.08;
    private static final int MAX_RECOMMENDATIONS = 5;

    private record EntryVector(
            VocabularyEntry entry,
            Map<String, Double> weights,
            double norm) {
    }

    private record VectorSnapshot(
            Map<Long, EntryVector> vectors) {
    }

    private record ScoredCandidate(
            VocabularyEntry entry,
            double score) {
    }

    private final VocabularyEntryRepository vocabularyRepository;
    private final KnowledgeRelationRepository relationRepository;
    private final TextTokenizer tokenizer;
    private final AtomicReference<VectorSnapshot> vectorSnapshot =
            new AtomicReference<>();

    public RelationRecommendationService(
            VocabularyEntryRepository vocabularyRepository,
            KnowledgeRelationRepository relationRepository,
            TextTokenizer tokenizer) {

        this.vocabularyRepository = vocabularyRepository;
        this.relationRepository = relationRepository;
        this.tokenizer = tokenizer;
    }

    // 詞條異動後使向量快照失效，下次推薦時再重建
    public void invalidateVectors() {
        vectorSnapshot.set(null);
    }

    // 讀取某詞條已確認與待確認的關聯推薦
    @Transactional(readOnly = true)
    public RelationRecommendationSummary getRecommendations(Long entryId) {

        requireEntry(entryId);
        return buildSummary(entryId);
    }

    // 重新計算推薦，並覆寫該詞條尚未確認的候選
    @Transactional
    public RelationRecommendationSummary generate(Long entryId) {

        VocabularyEntry source = requireEntry(entryId);
        VectorSnapshot snapshot = getVectorSnapshot();
        Map<Long, EntryVector> vectors = snapshot.vectors();
        EntryVector sourceVector = vectors.get(entryId);
        Set<Long> excludedIds = loadExcludedIds(entryId);

        List<ScoredCandidate> candidates = new ArrayList<>();

        if (sourceVector != null && sourceVector.norm() > 0) {
            for (EntryVector other : vectors.values()) {
                VocabularyEntry candidate = other.entry();

                // 只推薦跨語言詞條：英文詞條配日文、日文詞條配英文
                if (candidate.getLanguage().equals(source.getLanguage())) {
                    continue;
                }
                if (excludedIds.contains(candidate.getId())) {
                    continue;
                }
                if (StubExplanation.isStub(candidate.getChineseExplanation())) {
                    continue;
                }

                double score = cosine(sourceVector, other);
                if (score >= SIMILARITY_THRESHOLD) {
                    candidates.add(new ScoredCandidate(candidate, score));
                }
            }
        }

        candidates.sort(Comparator
                .comparingDouble(ScoredCandidate::score)
                .reversed()
                .thenComparing(item -> item.entry().getId()));

        relationRepository.deleteUnconfirmedBySource(
                RELATION_VOCABULARY, entryId,
                RELATION_VOCABULARY, RELATION_RELATED);

        int limit = Math.min(MAX_RECOMMENDATIONS, candidates.size());
        for (int index = 0; index < limit; index++) {
            ScoredCandidate candidate = candidates.get(index);
            KnowledgeRelation relation = new KnowledgeRelation();
            relation.setSourceType(RELATION_VOCABULARY);
            relation.setSourceId(entryId);
            relation.setTargetType(RELATION_VOCABULARY);
            relation.setTargetId(candidate.entry().getId());
            relation.setRelationType(RELATION_RELATED);
            relation.setSimilarityScore(roundScore(candidate.score()));
            relation.setConfirmed(false);
            relationRepository.save(relation);
        }

        return buildSummary(entryId);
    }

    // 使用者確認推薦，固化為正式關聯，並清掉另一方向尚未確認的重複推薦
    @Transactional
    public RelationRecommendationResponse confirm(Long relationId) {

        KnowledgeRelation relation = requireRelatedRelation(relationId);
        if (!relation.isConfirmed()) {
            relation.setConfirmed(true);
            relationRepository.save(relation);
        }
        deletePendingReverse(relation);
        return toResponse(relation);
    }

    // 使用者忽略推薦，保留記錄以免重新產生時再次出現，並清掉反向重複推薦
    @Transactional
    public void ignore(Long relationId) {

        KnowledgeRelation relation = requireRelatedRelation(relationId);
        relation.setIgnored(true);
        relationRepository.save(relation);
        deletePendingReverse(relation);
    }

    private void deletePendingReverse(KnowledgeRelation relation) {

        List<KnowledgeRelation> duplicates = relationRepository
                .findVocabularyPairs(
                        RELATION_VOCABULARY,
                        RELATION_RELATED,
                        List.of(relation.getSourceId(), relation.getTargetId()))
                .stream()
                .filter(item -> item.getSourceId().equals(relation.getTargetId())
                        && item.getTargetId().equals(relation.getSourceId()))
                .filter(item -> !item.isConfirmed() && !item.isIgnored())
                .toList();

        if (!duplicates.isEmpty()) {
            relationRepository.deleteAll(duplicates);
        }
    }

    private VocabularyEntry requireEntry(Long entryId) {

        return vocabularyRepository.findById(entryId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "找不到這筆單字資料"));
    }

    private KnowledgeRelation requireRelatedRelation(Long relationId) {

        KnowledgeRelation relation = relationRepository.findById(relationId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "找不到這筆關聯"));

        if (!RELATION_VOCABULARY.equals(relation.getSourceType())
                || !RELATION_VOCABULARY.equals(relation.getTargetType())
                || !RELATION_RELATED.equals(relation.getRelationType())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "只能操作詞條的推薦關聯");
        }

        return relation;
    }

    // 已存在對應（TRANSLATION）、已確認或已忽略（RELATED）的詞條不再推薦；
    // 對方產生的反向待確認推薦也排除，避免同一詞對出現兩筆
    private Set<Long> loadExcludedIds(Long entryId) {

        Set<Long> excluded = new HashSet<>();
        excluded.add(entryId);

        addPartners(excluded, relationRepository.findVocabularyPairs(
                RELATION_VOCABULARY, RELATION_TRANSLATION, List.of(entryId)), entryId);

        for (KnowledgeRelation relation : relationRepository.findVocabularyPairs(
                RELATION_VOCABULARY, RELATION_RELATED, List.of(entryId))) {
            boolean ownPending = relation.getSourceId().equals(entryId)
                    && !relation.isConfirmed()
                    && !relation.isIgnored();
            if (!ownPending) {
                addPartners(excluded, List.of(relation), entryId);
            }
        }

        return excluded;
    }

    private void addPartners(
            Set<Long> excluded,
            List<KnowledgeRelation> relations,
            Long entryId) {

        for (KnowledgeRelation relation : relations) {
            if (relation.getSourceId().equals(entryId)) {
                excluded.add(relation.getTargetId());
            }
            if (relation.getTargetId().equals(entryId)) {
                excluded.add(relation.getSourceId());
            }
        }
    }

    // 向量快照只建一次，詞條異動後由 VocabularyEntryService 呼叫 invalidateVectors
    private VectorSnapshot getVectorSnapshot() {

        VectorSnapshot current = vectorSnapshot.get();

        if (current != null) {
            return current;
        }

        synchronized (this) {
            current = vectorSnapshot.get();

            if (current != null) {
                return current;
            }

            List<VocabularyEntry> entries = vocabularyRepository.findAll();
            VectorSnapshot built = new VectorSnapshot(buildVectors(entries));
            vectorSnapshot.set(built);
            return built;
        }
    }

    // 以全部詞條的中文釋義建立 TF-IDF 向量
    private Map<Long, EntryVector> buildVectors(List<VocabularyEntry> entries) {

        Map<Long, Map<String, Integer>> termFrequencies = new LinkedHashMap<>();
        Map<String, Integer> documentFrequency = new HashMap<>();
        int documentCount = entries.size();

        for (VocabularyEntry entry : entries) {
            Map<String, Integer> counts = new HashMap<>();

            if (entry.getChineseExplanation() != null
                    && !StubExplanation.isStub(entry.getChineseExplanation())) {
                for (String token : tokenizer.tokenizeChineseBigrams(
                        entry.getChineseExplanation())) {
                    counts.merge(token, 1, Integer::sum);
                }
            }

            termFrequencies.put(entry.getId(), counts);
            for (String token : counts.keySet()) {
                documentFrequency.merge(token, 1, Integer::sum);
            }
        }

        Map<Long, VocabularyEntry> entriesById = entries.stream()
                .collect(Collectors.toMap(
                        VocabularyEntry::getId,
                        Function.identity(),
                        (first, second) -> first));

        Map<Long, EntryVector> vectors = new HashMap<>();

        for (Map.Entry<Long, Map<String, Integer>> item :
                termFrequencies.entrySet()) {

            Map<String, Double> weights = new HashMap<>();
            double sumSquares = 0;

            for (Map.Entry<String, Integer> term :
                    item.getValue().entrySet()) {

                double idf = Math.log(
                        (double) (documentCount + 1)
                                / (documentFrequency.get(term.getKey()) + 1)) + 1.0;
                double weight = (1.0 + Math.log(term.getValue())) * idf;

                weights.put(term.getKey(), weight);
                sumSquares += weight * weight;
            }

            vectors.put(item.getKey(), new EntryVector(
                    entriesById.get(item.getKey()),
                    weights,
                    Math.sqrt(sumSquares)));
        }

        return vectors;
    }

    private double cosine(EntryVector first, EntryVector second) {

        if (first.norm() == 0 || second.norm() == 0) {
            return 0;
        }

        EntryVector smaller = first.weights().size() <= second.weights().size()
                ? first
                : second;
        EntryVector larger = smaller == first ? second : first;

        double dotProduct = 0;
        for (Map.Entry<String, Double> term : smaller.weights().entrySet()) {
            Double otherWeight = larger.weights().get(term.getKey());
            if (otherWeight != null) {
                dotProduct += term.getValue() * otherWeight;
            }
        }

        return dotProduct / (first.norm() * second.norm());
    }

    private double roundScore(double score) {

        return Math.round(score * 10000.0) / 10000.0;
    }

    private RelationRecommendationSummary buildSummary(Long entryId) {

        List<KnowledgeRelation> confirmed = relationRepository
                .findRelationsBySourceAndConfirmed(
                        RELATION_VOCABULARY, entryId,
                        RELATION_VOCABULARY, RELATION_RELATED, true);
        List<KnowledgeRelation> pending = relationRepository
                .findRelationsBySourceAndConfirmed(
                        RELATION_VOCABULARY, entryId,
                        RELATION_VOCABULARY, RELATION_RELATED, false);

        List<Long> targetIds = new ArrayList<>();
        confirmed.forEach(relation -> targetIds.add(relation.getTargetId()));
        pending.forEach(relation -> targetIds.add(relation.getTargetId()));

        Map<Long, VocabularyEntry> targets = vocabularyRepository
                .findAllById(targetIds).stream()
                .collect(Collectors.toMap(
                        VocabularyEntry::getId,
                        Function.identity(),
                        (first, second) -> first));

        return new RelationRecommendationSummary(
                mapRelations(confirmed, targets),
                mapRelations(pending, targets));
    }

    private List<RelationRecommendationResponse> mapRelations(
            List<KnowledgeRelation> relations,
            Map<Long, VocabularyEntry> targets) {

        return relations.stream()
                .map(relation -> toResponse(
                        relation, targets.get(relation.getTargetId())))
                .toList();
    }

    private RelationRecommendationResponse toResponse(KnowledgeRelation relation) {

        VocabularyEntry target = vocabularyRepository
                .findById(relation.getTargetId())
                .orElse(null);

        return toResponse(relation, target);
    }

    private RelationRecommendationResponse toResponse(
            KnowledgeRelation relation,
            VocabularyEntry target) {

        return new RelationRecommendationResponse(
                relation.getId(),
                target != null ? target.getId() : relation.getTargetId(),
                target != null ? target.getTerm() : null,
                target != null ? target.getLanguage() : null,
                target != null ? target.getChineseExplanation() : null,
                relation.getSimilarityScore(),
                relation.isConfirmed());
    }
}
