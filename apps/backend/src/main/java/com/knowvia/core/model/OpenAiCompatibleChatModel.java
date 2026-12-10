package com.knowvia.core.model;

import java.net.ConnectException;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpConnectTimeoutException;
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
import javax.net.ssl.SSLHandshakeException;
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

    static URI endpoint(String baseUrl) {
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
        var provider = java.util.Arrays.stream(ModelProvider.values())
                .filter(preset -> preset.base != null && preset.base.getHost().equalsIgnoreCase(endpoint.getHost()))
                .findFirst().orElse(ModelProvider.GATEWAY);
        return generate(provider, endpoint, name, apiKey, jsonMode, instructions, content);
    }

    /** 网页凭据使用服务端指定的供应商地址，浏览器提交内容不能改变密钥的发送目标。 */
    Reply generate(ModelProvider provider, URI base, String model, String key, String instructions, String content) throws Failure {
        return generate(provider, base.resolve("chat/completions"), model, key, provider.jsonMode, instructions, content);
    }

    /** 画面证据复用已配置的 OpenAI 地址和错误处理，仅此入口接受内联图片。 */
    Reply generateVision(URI base, String model, String key, String instructions, List<Map<String, Object>> content) throws Failure {
        return generate(ModelProvider.OPENAI, base.resolve("chat/completions"), model, key, true, instructions, content);
    }

    void check(ModelProvider provider, URI base, String model, String key) throws Failure {
        // 通义千问使用真实极短请求验证模型访问。其余预设使用已公布的模型列表接口。
        if (provider == ModelProvider.QWEN) {
            send(provider, chatRequest(base.resolve("chat/completions"), key,
                    payload(provider, model, 32, false, "Reply briefly.", "Say OK.")), Duration.ofSeconds(12));
            return;
        }
        var body = send(provider, HttpRequest.newBuilder(base.resolve("models")).header("Authorization", "Bearer " + key).GET(),
                Duration.ofSeconds(8));
        for (var entry : body.path("data")) {
            if (model.equals(entry.path("id").asString("").replaceFirst("^models/", ""))) return;
        }
        throw new Failure("model_missing");
    }

    private Reply generate(ModelProvider provider, URI target, String model, String key, boolean structured,
                           String instructions, Object content)
            throws Failure {
        if (maxOutputTokens <= 0 || timeout.isNegative() || timeout.isZero() || timeout.compareTo(Duration.ofSeconds(90)) > 0) {
            throw new Failure("not_configured");
        }
        var request = chatRequest(target, key, payload(provider, model, maxOutputTokens, structured, instructions, content));
        var body = send(provider, request, timeout);
        var choice = body.path("choices").path(0);
        String answer = choice.path("message").path("content").asString("");
        if ("length".equals(choice.path("finish_reason").asString(""))) throw new Failure("model_output_truncated");
        if ("content_filter".equals(choice.path("finish_reason").asString(""))) throw new Failure("model_content_blocked");
        if (answer.isBlank()) throw new Failure("model_output_empty");
        return new Reply(answer, body.path("model").asString(model));
    }

    private tools.jackson.databind.node.ObjectNode payload(ModelProvider provider, String model, int tokens,
                                                          boolean structured, String instructions, Object content) {
        var payload = json.createObjectNode();
        payload.put("model", model).put(provider.tokenField, tokens);
        payload.set("messages", json.valueToTree(List.of(Map.of("role", "system", "content", instructions),
                Map.of("role", "user", "content", content))));
        if (structured) payload.putObject("response_format").put("type", "json_object");
        // 只向支持此开关的供应商发送专有参数，给短结构化回答留出输出空间。
        if (provider == ModelProvider.DEEPSEEK) payload.putObject("thinking").put("type", "disabled");
        return payload;
    }

    private HttpRequest.Builder chatRequest(URI target, String key, tools.jackson.databind.JsonNode payload) {
        var request = HttpRequest.newBuilder(target).header("Content-Type", "application/json");
        if (!key.isEmpty()) request.header("Authorization", "Bearer " + key);
        return request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)));
    }

    private tools.jackson.databind.JsonNode send(ModelProvider provider, HttpRequest.Builder request, Duration deadline) throws Failure {
        var pending = http.sendAsync(request.timeout(deadline).build(), HttpResponse.BodyHandlers.ofString());
        try {
            // 同时限制响应头和正文读取，供应商半途卡住时也能在租约到期前释放工作线程。
            var response = pending.get(deadline.toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw ModelErrors.http(provider, response.statusCode(), response.body(), response.headers(), json);
            }
            return json.readTree(response.body());
        } catch (TimeoutException timeoutFailure) {
            pending.cancel(true);
            throw new Failure("model_timeout");
        } catch (ExecutionException connectionFailure) {
            Throwable cause = connectionFailure.getCause();
            if (cause instanceof ConnectException || cause instanceof UnknownHostException
                    || cause instanceof SSLHandshakeException || cause instanceof HttpConnectTimeoutException) {
                throw new Failure("model_connection");
            }
            throw new Failure(cause instanceof HttpTimeoutException ? "model_timeout" : "model_network");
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
