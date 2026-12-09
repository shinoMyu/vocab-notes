package com.vocabnotes.service;

import com.vocabnotes.dto.TagRequest;
import com.vocabnotes.dto.TagResponse;
import com.vocabnotes.entity.NoteTag;
import com.vocabnotes.entity.Tag;
import com.vocabnotes.repository.NoteTagRepository;
import com.vocabnotes.repository.TagRepository;
import com.vocabnotes.repository.VocabularyEntryRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

@Service
public class TagService {

    public static final String CATEGORY_CUSTOM = "CUSTOM";

    private static final String DEFAULT_COLOR = "gray";

    private static final Set<String> COLORS = Set.of(
            "gray", "brown", "orange", "yellow", "green",
            "blue", "purple", "pink", "red"
    );

    private final TagRepository tagRepository;
    private final NoteTagRepository noteTagRepository;
    private final VocabularyEntryRepository vocabularyRepository;

    public TagService(
            TagRepository tagRepository,
            NoteTagRepository noteTagRepository,
            VocabularyEntryRepository vocabularyRepository) {

        this.tagRepository = tagRepository;
        this.noteTagRepository = noteTagRepository;
        this.vocabularyRepository = vocabularyRepository;
    }

    @Transactional(readOnly = true)
    public List<TagResponse> getAll() {
        return tagRepository
                .findByCategoryOrderByNameAsc(CATEGORY_CUSTOM)
                .stream()
                .map(TagResponse::from)
                .toList();
    }

    @Transactional
    public TagResponse create(TagRequest request) {
        String name = normalizeName(request.name());

        if (tagRepository.existsByNameAndCategory(name, CATEGORY_CUSTOM)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "已有同名標籤"
            );
        }

        Tag tag = new Tag();
        tag.setName(name);
        tag.setCategory(CATEGORY_CUSTOM);
        tag.setColor(normalizeColor(request.color()));

        return TagResponse.from(tagRepository.save(tag));
    }

    @Transactional
    public TagResponse update(Long id, TagRequest request) {
        Tag tag = findTag(id);

        if (request.name() != null) {
            String name = normalizeName(request.name());

            if (tagRepository.existsByNameAndCategoryAndIdNot(
                    name, CATEGORY_CUSTOM, id)) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "已有同名標籤"
                );
            }

            tag.setName(name);
        }

        if (request.color() != null) {
            tag.setColor(normalizeColor(request.color()));
        }

        return TagResponse.from(tagRepository.save(tag));
    }

    // note_tag 的外鍵是 ON DELETE CASCADE，關聯會一起清掉
    @Transactional
    public void delete(Long id) {
        tagRepository.delete(findTag(id));
    }

    @Transactional
    public void attach(Long entryId, Long tagId) {
        requireEntry(entryId);
        findTag(tagId);

        if (noteTagRepository.existsByVocabularyEntryIdAndTagId(
                entryId, tagId)) {
            return;
        }

        NoteTag link = new NoteTag();
        link.setVocabularyEntryId(entryId);
        link.setTagId(tagId);

        noteTagRepository.save(link);
    }

    @Transactional
    public void detach(Long entryId, Long tagId) {
        requireEntry(entryId);

        noteTagRepository.deleteByVocabularyEntryIdAndTagId(entryId, tagId);
    }

    private Tag findTag(Long id) {
        return tagRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "找不到這個標籤"
                ));
    }

    private void requireEntry(Long entryId) {
        if (!vocabularyRepository.existsById(entryId)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "找不到這筆單字資料"
            );
        }
    }

    private String normalizeName(String name) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "標籤名稱不可空白"
            );
        }

        return name.trim();
    }

    private String normalizeColor(String color) {
        if (color == null || color.isBlank()) {
            return DEFAULT_COLOR;
        }

        if (!COLORS.contains(color)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "不支援的標籤顏色"
            );
        }

        return color;
    }
}
