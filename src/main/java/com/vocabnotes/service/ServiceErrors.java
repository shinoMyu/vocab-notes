package com.vocabnotes.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

// 服務層共用的回應錯誤，讓相同情境的狀態碼與訊息維持一致
final class ServiceErrors {

    private ServiceErrors() {
    }

    static ResponseStatusException vocabularyNotFound() {
        return new ResponseStatusException(
                HttpStatus.NOT_FOUND, "找不到這筆單字資料");
    }

    static ResponseStatusException noteNotFound() {
        return new ResponseStatusException(
                HttpStatus.NOT_FOUND, "找不到這筆筆記資料");
    }
}
