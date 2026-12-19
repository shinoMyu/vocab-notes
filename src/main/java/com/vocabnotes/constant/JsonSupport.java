package com.vocabnotes.constant;

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

// 服務層共用同一個 JSON 序列化設定
public final class JsonSupport {

    public static final ObjectMapper MAPPER = JsonMapper.builder().build();

    private JsonSupport() {
    }
}
