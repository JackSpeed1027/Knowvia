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
        boolean officialDeepSeek = "https".equals(endpoint.getScheme()) && "api.deepseek.com".equalsIgnoreCase(endpoint.getHost());
        return generate(endpoint, name, apiKey, jsonMode, officialDeepSeek, instructions, content);
    }

    /** 网页凭据使用服务端指定的供应商地址，浏览器提交内容不能改变密钥的发送目标。 */
    Reply generateDeepSeek(URI base, String model, String key, String instructions, String content) throws Failure {
        return generate(base.resolve("chat/completions"), model, key, true, true, instructions, content);
    }

    void checkDeepSeek(URI base, String model, String key) throws Failure {
        // GET /models 只核对鉴权和目标模型是否存在，不提交任何文章内容。
        var body = send(HttpRequest.newBuilder(base.resolve("models")).header("Authorization", "Bearer " + key).GET(),
                Duration.ofSeconds(8));
        for (var entry : body.path("data")) {
            if (model.equals(entry.path("id").asString(""))) return;
        }
        throw new Failure("model_missing");
    }

    private Reply generate(URI target, String model, String key, boolean structured, boolean deepSeek,
                           String instructions, String content)
            throws Failure {
        var payload = json.createObjectNode();
        payload.put("model", model).put("max_tokens", maxOutputTokens);
        payload.set("messages", json.valueToTree(List.of(Map.of("role", "system", "content", instructions),
                Map.of("role", "user", "content", content))));
        if (structured) payload.putObject("response_format").put("type", "json_object");
        // 短 JSON 生成把输出额度留给最终答案。自定义兼容服务不发送 DeepSeek 专有参数。
        if (deepSeek) payload.putObject("thinking").put("type", "disabled");
        if (maxOutputTokens <= 0 || timeout.isNegative() || timeout.isZero() || timeout.compareTo(Duration.ofSeconds(90)) > 0) {
            throw new Failure("not_configured");
        }
        var request = HttpRequest.newBuilder(target).header("Content-Type", "application/json");
        if (!key.isEmpty()) request.header("Authorization", "Bearer " + key);
        var body = send(request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))), timeout);
        var choice = body.path("choices").path(0);
        String answer = choice.path("message").path("content").asString("");
        if ("length".equals(choice.path("finish_reason").asString(""))) throw new Failure("model_output_truncated");
        if (answer.isBlank()) throw new Failure("model_output_empty");
        return new Reply(answer, body.path("model").asString(model));
    }

    private tools.jackson.databind.JsonNode send(HttpRequest.Builder request, Duration deadline) throws Failure {
        var pending = http.sendAsync(request.timeout(deadline).build(), HttpResponse.BodyHandlers.ofString());
        try {
            // 同时限制响应头和正文读取，供应商半途卡住时也能在租约到期前释放工作线程。
            var response = pending.get(deadline.toMillis(), TimeUnit.MILLISECONDS);
            switch (response.statusCode()) {
                case 200 -> { /* 成功响应继续校验内容。 */ }
                case 401, 403 -> throw new Failure("model_auth");
                case 429 -> throw new Failure("model_rate_limit");
                default -> throw new Failure(response.statusCode() >= 500 ? "model_unavailable" : "model_request");
            }
            return json.readTree(response.body());
        } catch (TimeoutException timeoutFailure) {
            pending.cancel(true);
            throw new Failure("model_timeout");
        } catch (ExecutionException connectionFailure) {
            throw new Failure(connectionFailure.getCause() instanceof HttpTimeoutException ? "model_timeout" : "model_unavailable");
        } catch (JacksonException invalidJson) {
            throw new Failure("model_response_format");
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
