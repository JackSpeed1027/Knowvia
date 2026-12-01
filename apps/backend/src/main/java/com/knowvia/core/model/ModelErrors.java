package com.knowvia.core.model;

import java.net.http.HttpHeaders;
import java.time.Duration;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Set;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/** 先匹配供应商结构化错误码，再按 HTTP 分类。上游原始消息可能包含输入或敏感值，不回显。 */
final class ModelErrors {
    private static final Set<String> OPENAI_ACCOUNT_LIMITS = Set.of("insufficient_quota",
            "billing_hard_limit_reached", "organization_spend_limit_exceeded",
            "project_spend_limit_exceeded", "organization_usage_limit_exceeded");

    private ModelErrors() {}

    static ChatModel.Failure http(ModelProvider provider, int status, String body, HttpHeaders headers, ObjectMapper json) {
        String code = "";
        try {
            var root = json.readTree(body);
            if (root != null) {
                var error = root.path("error");
                code = error.path("code").asString(root.path("code").asString("")).toLowerCase(Locale.ROOT);
            }
        } catch (JacksonException ignored) {
            // 供应商代理可能返回 HTML 或空响应，仍使用已收到的 HTTP 状态。
        }
        String kind = classify(provider, status, code);
        Integer retry = switch (kind) {
            case "model_rate_limit", "model_quota_or_rate", "model_overloaded", "model_unavailable" ->
                    headers.firstValue("Retry-After").map(ModelErrors::retrySeconds).orElse(null);
            default -> null;
        };
        return new ChatModel.Failure(kind, status, retry);
    }

    private static String classify(ModelProvider provider, int status, String code) {
        if (status == 402 || provider == ModelProvider.QWEN && "arrearage".equals(code)) return "model_balance";
        if (provider == ModelProvider.OPENAI && OPENAI_ACCOUNT_LIMITS.contains(code)) return "model_quota";
        if (provider == ModelProvider.GROQ && status == 498 || "server_is_overloaded".equals(code)) return "model_overloaded";
        if ("invalid_api_key".equals(code) || "invalidapikey".equals(code)) return "model_auth";
        if ("model_not_found".equals(code) || "model_not_supported".equals(code)) return "model_missing";
        if ("context_length_exceeded".equals(code)) return "model_input_limit";
        if ("content_filter".equals(code) || "content_policy_violation".equals(code)) return "model_content_blocked";
        if (status == 429 && provider == ModelProvider.GEMINI) return "model_quota_or_rate";
        if (status == 429 && provider == ModelProvider.GATEWAY && "insufficient_quota".equals(code)) return "model_quota_or_rate";
        return switch (status) {
            case 401 -> "model_auth";
            case 403 -> "model_permission";
            case 404 -> "model_missing";
            case 408, 504 -> "model_upstream_timeout";
            case 413 -> "model_input_limit";
            case 429 -> "model_rate_limit";
            case 503 -> "model_overloaded";
            default -> status >= 500 ? "model_unavailable" : "model_request";
        };
    }

    private static Integer retrySeconds(String header) {
        try {
            return (int) Math.clamp(Long.parseLong(header), 1L, 86_400L);
        } catch (NumberFormatException ignored) {
            try {
                long seconds = Duration.between(ZonedDateTime.now(), ZonedDateTime.parse(header, DateTimeFormatter.RFC_1123_DATE_TIME)).toSeconds();
                return (int) Math.clamp(seconds, 1L, 86_400L);
            } catch (java.time.format.DateTimeParseException invalid) {
                return null;
            }
        }
    }
}
