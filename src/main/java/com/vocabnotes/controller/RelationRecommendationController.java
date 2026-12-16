package com.vocabnotes.controller;

import com.vocabnotes.dto.RelationRecommendationResponse;
import com.vocabnotes.dto.RelationRecommendationSummary;
import com.vocabnotes.service.RelationRecommendationService;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(originPatterns = "http://localhost:*")
public class RelationRecommendationController {

    private final RelationRecommendationService recommendationService;

    public RelationRecommendationController(
            RelationRecommendationService recommendationService) {
        this.recommendationService = recommendationService;
    }

    // 查詢某詞條的關聯推薦（已確認與待確認）
    @GetMapping("/vocabulary/{id}/recommendations")
    public RelationRecommendationSummary getRecommendations(
            @PathVariable Long id) {
        return recommendationService.getRecommendations(id);
    }

    // 重新計算並產生該詞條的關聯推薦
    @PostMapping("/vocabulary/{id}/recommendations")
    public RelationRecommendationSummary generateRecommendations(
            @PathVariable Long id) {
        return recommendationService.generate(id);
    }

    // 確認某筆推薦關聯
    @PatchMapping("/relations/{relationId}/confirm")
    public RelationRecommendationResponse confirmRecommendation(
            @PathVariable Long relationId) {
        return recommendationService.confirm(relationId);
    }

    // 忽略某筆推薦關聯
    @PatchMapping("/relations/{relationId}/ignore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void ignoreRecommendation(@PathVariable Long relationId) {
        recommendationService.ignore(relationId);
    }
}
