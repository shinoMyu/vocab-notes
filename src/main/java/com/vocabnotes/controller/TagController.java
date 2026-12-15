package com.vocabnotes.controller;

import com.vocabnotes.dto.TagRequest;
import com.vocabnotes.dto.TagResponse;
import com.vocabnotes.service.TagService;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@CrossOrigin(originPatterns = "http://localhost:*")
public class TagController {

    private final TagService tagService;

    public TagController(TagService tagService) {
        this.tagService = tagService;
    }

    // 列出自訂標籤；指定 language 時只回傳適用的語言
    @GetMapping("/tags")
    public List<TagResponse> getAll(
            @RequestParam(required = false) String language) {
        return tagService.getAll(language);
    }

    // 新增標籤（可指定顏色）
    @PostMapping("/tags")
    @ResponseStatus(HttpStatus.CREATED)
    public TagResponse create(@RequestBody TagRequest request) {
        return tagService.create(request);
    }

    // 修改標籤名稱或顏色
    @PatchMapping("/tags/{id}")
    public TagResponse update(
            @PathVariable Long id,
            @RequestBody TagRequest request) {
        return tagService.update(id, request);
    }

    // 刪除標籤，底下的關聯會一起清掉
    @DeleteMapping("/tags/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        tagService.delete(id);
    }

    // 把標籤掛到單字上
    @PutMapping("/vocabulary/{entryId}/tags/{tagId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void attach(
            @PathVariable Long entryId,
            @PathVariable Long tagId) {
        tagService.attach(entryId, tagId);
    }

    // 把標籤從單字上移除
    @DeleteMapping("/vocabulary/{entryId}/tags/{tagId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void detach(
            @PathVariable Long entryId,
            @PathVariable Long tagId) {
        tagService.detach(entryId, tagId);
    }
}
