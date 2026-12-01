package com.knowvia.core.model;

import java.net.http.HttpHeaders;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

class ModelErrorsTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test
    void distinguishesBalanceFromProviderSpecificQuotasAndRateLimits() {
        // 同一个错误码在两个供应商的官方契约里含义不同。
        assertThat(failure(ModelProvider.OPENAI, 429, "insufficient_quota").code()).isEqualTo("model_quota");
        assertThat(failure(ModelProvider.QWEN, 429, "insufficient_quota").code()).isEqualTo("model_rate_limit");
        assertThat(failure(ModelProvider.DEEPSEEK, 402, "").code()).isEqualTo("model_balance");
        assertThat(failure(ModelProvider.QWEN, 403, "Arrearage").code()).isEqualTo("model_balance");
        assertThat(failure(ModelProvider.GEMINI, 429, "").code()).isEqualTo("model_quota_or_rate");
        assertThat(failure(ModelProvider.GROQ, 498, "").code()).isEqualTo("model_overloaded");
        assertThat(failure(ModelProvider.OPENAI, 403, "").code()).isEqualTo("model_permission");
    }

    @Test
    void preservesRetryHintAndHttpStatusWithoutRevealingProviderBody() {
        var limited = failure(ModelProvider.OPENAI, 429, "rate_limit_exceeded");
        assertThat(limited.retryAfterSeconds()).isEqualTo(27);
        assertThat(limited.httpStatus()).isEqualTo(429);
        assertThat(limited.getMessage()).isEqualTo("model_rate_limit");
        assertThat(failure(ModelProvider.OPENAI, 429, "insufficient_quota").retryAfterSeconds()).isNull();
    }

    private ChatModel.Failure failure(ModelProvider provider, int status, String code) {
        var headers = HttpHeaders.of(Map.of("Retry-After", List.of("27")), (name, value) -> true);
        String body = """
                {"error":{"code":"%s","message":"这段上游原文不应回显"}}
                """.formatted(code);
        return ModelErrors.http(provider, status, body, headers, json);
    }
}
