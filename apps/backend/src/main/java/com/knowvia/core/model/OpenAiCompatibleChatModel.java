package com.knowvia.core.model;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/** 供应商 HTTP 协议适配器，唯一接触密钥的业务组件。 */
@Component
class OpenAiCompatibleChatModel implements ChatModel {
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final URI endpoint;
    private final String name;
    private final String apiKey;
    private final Duration timeout;
    private final int maxOutputTokens;
    private final boolean jsonMode;

    OpenAiCompatibleChatModel(ObjectMapper json, @Value("${knowvia.model.base-url}") String baseUrl,
                              @Value("${knowvia.model.name}") String name, @Value("${knowvia.model.api-key}") String apiKey,
                              @Value("${knowvia.model.timeout}") Duration timeout,
                              @Value("${knowvia.model.max-output-tokens}") int maxOutputTokens,
                              @Value("${knowvia.model.json-mode}") boolean jsonMode) {
        this.json = json;
        this.endpoint = endpoint(baseUrl.strip());
        this.name = name.strip();
        this.apiKey = apiKey.strip();
        // 单次 HTTP 调用须短于任务租约，配置异常时保留正文阅读能力。
        this.timeout = timeout;
        this.maxOutputTokens = maxOutputTokens;
        this.jsonMode = jsonMode;
    }

    private static URI endpoint(String baseUrl) {
        if (baseUrl.isEmpty()) return null;
        try {
            URI uri = URI.create(baseUrl);
            if ((!"https".equalsIgnoreCase(uri.getScheme()) && !"http".equalsIgnoreCase(uri.getScheme()))
                    || uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                    || uri.getRawFragment() != null) return null;
            return URI.create(baseUrl.replaceAll("/+$", "") + "/chat/completions");
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    @Override
    public boolean configured() {
        return endpoint != null && !name.isEmpty() && !timeout.isNegative() && !timeout.isZero()
                && timeout.compareTo(Duration.ofSeconds(90)) <= 0 && maxOutputTokens > 0
                && (apiKey.isEmpty() || apiKey.chars().allMatch(character -> character >= 33 && character <= 126));
    }

    @Override
    public Reply generateJson(String instructions, String content) throws Failure {
        if (!configured()) throw new Failure("not_configured");
        var payload = json.createObjectNode();
        payload.put("model", name).put("max_tokens", maxOutputTokens);
        payload.set("messages", json.valueToTree(List.of(Map.of("role", "system", "content", instructions),
                Map.of("role", "user", "content", content))));
        if (jsonMode) payload.putObject("response_format").put("type", "json_object");
        var request = HttpRequest.newBuilder(endpoint).timeout(timeout).header("Content-Type", "application/json");
        if (!apiKey.isEmpty()) request.header("Authorization", "Bearer " + apiKey);
        var pending = http.sendAsync(request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build(),
                HttpResponse.BodyHandlers.ofString());
        try {
            // 同时限制响应头和正文读取，供应商半途卡住时也能在租约到期前释放工作线程。
            var response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            switch (response.statusCode()) {
                case 200 -> { /* 成功响应继续校验内容。 */ }
                case 401, 403 -> throw new Failure("model_auth");
                case 429 -> throw new Failure("model_rate_limit");
                default -> throw new Failure(response.statusCode() >= 500 ? "model_unavailable" : "model_request");
            }
            var body = json.readTree(response.body());
            var choice = body.path("choices").path(0);
            String text = choice.path("message").path("content").asString("");
            if (text.isBlank() || "length".equals(choice.path("finish_reason").asString(""))) {
                throw new Failure("invalid_output");
            }
            return new Reply(text, body.path("model").asString(name));
        } catch (TimeoutException timeoutFailure) {
            pending.cancel(true);
            throw new Failure("model_timeout");
        } catch (ExecutionException connectionFailure) {
            throw new Failure(connectionFailure.getCause() instanceof HttpTimeoutException ? "model_timeout" : "model_unavailable");
        } catch (JacksonException invalidJson) {
            throw new Failure("invalid_output");
        } catch (InterruptedException interrupted) {
            pending.cancel(true);
            Thread.currentThread().interrupt();
            throw new Failure("model_unavailable");
        }
    }

    @PreDestroy
    void shutdown() {
        http.shutdownNow();
    }
}
