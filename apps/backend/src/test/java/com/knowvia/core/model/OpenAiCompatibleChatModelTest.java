package com.knowvia.core.model;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpenAiCompatibleChatModelTest {
    @Test
    void switchesModelAtACompatibleEndpointAndRejectsBlankOutput() throws Exception {
        // 使用真实 HTTP 回环服务检验自定义路径、鉴权和返回契约，不消费模型额度。
        var json = new ObjectMapper();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var payload = new AtomicReference<String>();
        var authorization = new AtomicReference<String>();
        server.createContext("/v1/chat/completions", exchange -> {
            try (exchange) {
                authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
                payload.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                String content = payload.get().contains("空输出") ? " " : "{}";
                var reply = json.createObjectNode().put("model", "actual-served-model");
                var choice = reply.putArray("choices").addObject();
                if (payload.get().contains("额度用完")) choice.put("finish_reason", "length");
                choice.putObject("message").put("content", content);
                byte[] bytes = json.writeValueAsBytes(reply);
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1/";
        var cloudStyle = new OpenAiCompatibleChatModel(json, base, "first", "fixture-key", Duration.ofSeconds(3), 200, true);
        var local = new OpenAiCompatibleChatModel(json, base, "local-name", "", Duration.ofSeconds(3), 100, false);
        try {
            assertThat(cloudStyle.generateJson("输出 JSON", "样例").model()).isEqualTo("actual-served-model");
            assertThat(authorization.get()).isEqualTo("Bearer fixture-key");
            assertThat(json.readTree(payload.get()).path("response_format").path("type").asString()).isEqualTo("json_object");
            // 视觉内容按兼容协议保留为结构化数组，同一个 HTTP 客户端处理鉴权。
            var picture = java.util.Map.<String, Object>of("type", "image_url",
                    "image_url", java.util.Map.of("url", "data:image/jpeg;base64,fixture"));
            cloudStyle.generateVision(java.net.URI.create(base), "gpt-5.2", "fixture-key", "阅读画面", java.util.List.of(picture));
            var item = json.readTree(payload.get()).path("messages").path(1).path("content").path(0);
            assertThat(item.path("image_url").path("url").asString()).isEqualTo("data:image/jpeg;base64,fixture");
            assertThatThrownBy(() -> local.generateJson("输出 JSON", "空输出"))
                    .isInstanceOfSatisfying(ChatModel.Failure.class, failure -> assertThat(failure.code()).isEqualTo("model_output_empty"));
            assertThat(authorization.get()).isNull();
            var request = json.readTree(payload.get());
            assertThat(request.path("model").asString()).isEqualTo("local-name");
            assertThat(request.has("response_format")).isFalse();
            assertThat(request.has("thinking")).isFalse();
            assertThatThrownBy(() -> local.generateJson("输出 JSON", "额度用完"))
                    .isInstanceOfSatisfying(ChatModel.Failure.class,
                            failure -> assertThat(failure.code()).isEqualTo("model_output_truncated"));
        } finally {
            cloudStyle.shutdown();
            local.shutdown();
            server.stop(0);
        }
    }
}
