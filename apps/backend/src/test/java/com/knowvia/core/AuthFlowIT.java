package com.knowvia.core;

import java.net.CookieManager;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import java.util.stream.StreamSupport;
import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.ConfigurableWebServerApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.JsonNode;
import com.knowvia.core.webcontent.WebPageFetcher;
import com.knowvia.core.webcontent.FixtureMinutePack;
import com.knowvia.core.reading.FixtureVisualCapture;
import com.knowvia.core.model.ChatModel;

import static org.assertj.core.api.Assertions.assertThat;

class AuthFlowIT {
    private static final String PASSWORD = "test-password-knowvia";
    private static final Pattern LINK_TOKEN = Pattern.compile("/verify-email\\?token=([A-Za-z0-9_-]{43})");
    private static final Pattern FORM_CSRF = Pattern.compile("name=\"_csrf\" value=\"([^\"]+)\"");
    private final ObjectMapper json = new ObjectMapper();
    @TempDir Path temporaryFiles;

    @Test
    void deliversMailVerifiesTwoAccountsAndIsolatesJdbcSessions() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String schema = "b2_it_" + suffix;
        String aliceEmail = "alice-" + suffix + "@example.test";
        String bobEmail = "bob-" + suffix + "@example.test";
        try (var provider = new DeepSeekFixture(); var app = start(schema, provider)) {
            String origin = "http://127.0.0.1:" + app.getWebServer().getPort();
            var jdbc = app.getBean(JdbcClient.class);
            try (var alice = new Client(origin); var bob = new Client(origin)) {
                assertThat(alice.get("/api/v1/auth/me").statusCode()).isEqualTo(401);
                assertThat(alice.get("/api/v1/me/workspace").statusCode()).isEqualTo(401);
                assertThat(alice.post("/api/v1/auth/register", credentials(aliceEmail), false).statusCode()).isEqualTo(403);
                assertThat(alice.post("/api/v1/auth/register", credentials(aliceEmail), true).statusCode()).isEqualTo(202);
                assertThat(alice.post("/api/v1/auth/register", credentials(aliceEmail.toUpperCase(java.util.Locale.ROOT)), true)
                        .statusCode()).isEqualTo(202);
                assertThat(alice.post("/api/v1/auth/login", credentials(aliceEmail), true).statusCode()).isEqualTo(401);

                String aliceToken = mailToken(aliceEmail);
                var page = alice.get("/verify-email?token=" + aliceToken);
                assertThat(page.statusCode()).isEqualTo(200);
                assertThat(alice.post("/api/v1/auth/login", credentials(aliceEmail), true).statusCode()).isEqualTo(401);
                String formToken = match(FORM_CSRF, page.body());
                assertThat(alice.form("/verify-email", "token=" + aliceToken + "&_csrf=" + formToken).statusCode()).isEqualTo(200);
                assertThat(alice.post("/api/v1/auth/verify-email", verification(aliceToken), true).statusCode()).isEqualTo(400);
                assertThat(alice.get("/api/v1/auth/me").statusCode()).isEqualTo(401);

                assertThat(bob.post("/api/v1/auth/register", credentials(bobEmail), true).statusCode()).isEqualTo(202);
                String expired = mailToken(bobEmail);
                jdbc.sql("""
                        UPDATE email_verification_token SET expires_at = now() - interval '1 second',
                            issued_at = now() - interval '2 minutes'
                        WHERE user_id = (SELECT id FROM app_user WHERE normalized_email = :email)
                        """).param("email", bobEmail).update();
                assertThat(bob.post("/api/v1/auth/verify-email", verification(expired), true).statusCode()).isEqualTo(400);
                assertThat(bob.post("/api/v1/auth/verification/resend", "{\"email\":\"" + bobEmail + "\"}", true)
                        .statusCode()).isEqualTo(202);
                String bobToken = mailToken(bobEmail, expired);
                try (var secondVerifier = new Client(origin); var callers = Executors.newFixedThreadPool(2)) {
                    var first = callers.submit(() -> bob.post("/api/v1/auth/verify-email", verification(bobToken), true).statusCode());
                    var second = callers.submit(() ->
                            secondVerifier.post("/api/v1/auth/verify-email", verification(bobToken), true).statusCode());
                    assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(204, 400);
                }

                String previousSession = alice.sessionId();
                assertThat(alice.post("/api/v1/auth/login", credentials(aliceEmail).replace(PASSWORD, "wrong"), true)
                        .statusCode()).isEqualTo(401);
                assertThat(alice.post("/api/v1/auth/login", credentials(aliceEmail), true).statusCode()).isEqualTo(204);
                assertThat(alice.sessionId()).isNotEqualTo(previousSession);
                assertThat(bob.post("/api/v1/auth/login", credentials(bobEmail), true).statusCode()).isEqualTo(204);
                for (var account : List.of(alice, bob)) {
                    assertThat(account.get("/api/v1/auth/me").statusCode()).isEqualTo(200);
                    assertThat(account.get("/api/v1/me/workspace").statusCode()).isEqualTo(200);
                }
                var aliceUser = json.readTree(alice.get("/api/v1/auth/me").body());
                var bobUser = json.readTree(bob.get("/api/v1/auth/me").body());
                assertThat(aliceUser.get("email").asString()).isEqualTo(aliceEmail);
                assertThat(bobUser.get("email").asString()).isEqualTo(bobEmail);
                assertThat(aliceUser.has("password")).isFalse();
                var aliceWorkspace = json.readTree(alice.get("/api/v1/me/workspace").body()).get("id").asString();
                var bobWorkspace = json.readTree(bob.get("/api/v1/me/workspace").body()).get("id").asString();
                assertThat(aliceWorkspace).isNotEqualTo(bobWorkspace);
                assertThat(json.readTree(alice.get("/api/v1/me/workspace?workspaceId=" + bobWorkspace).body())
                        .get("id").asString()).isEqualTo(aliceWorkspace);
                assertThat(jdbc.sql("SELECT count(*) FROM workspace").query(Long.class).single()).isEqualTo(2);
                assertThat(jdbc.sql("SELECT w.owner_user_id FROM workspace w WHERE w.id = :id")
                        .param("id", UUID.fromString(bobWorkspace)).query(UUID.class).single())
                        .isEqualTo(UUID.fromString(bobUser.get("id").asString()));

                verifyLibraryIsolation(alice, bob, aliceWorkspace, bobWorkspace, jdbc);
                verifyModelSettings(alice, bob, bobWorkspace, jdbc);

                String oldSession = alice.sessionId();
                assertThat(alice.post("/api/v1/auth/logout", "", true).statusCode()).isEqualTo(204);
                assertThat(alice.get("/api/v1/auth/me").statusCode()).isEqualTo(401);
                assertThat(alice.getWithSession("/api/v1/auth/me", oldSession).statusCode()).isEqualTo(401);
                assertThat(bob.get("/api/v1/auth/me").statusCode()).isEqualTo(200);
            }
        }
        // 重新启动应用上下文并重新登录，验证原数据库密文可由同一份本地自动生成的主密钥解密。
        try (var provider = new DeepSeekFixture(); var restarted = start(schema, provider);
             var bob = new Client("http://127.0.0.1:" + restarted.getWebServer().getPort())) {
            assertThat(bob.post("/api/v1/auth/login", credentials(bobEmail), true).statusCode()).isEqualTo(204);
            String model = "/api/v1/me/workspace/model";
            assertThat(json.readTree(bob.get(model).body()).path("configured").asBoolean()).isTrue();
            assertThat(json.readTree(bob.post(model + "/test", "", true).body()).path("connected").asBoolean()).isTrue();
        }
    }

    private ConfigurableWebServerApplicationContext start(String schema, DeepSeekFixture provider) {
        return (ConfigurableWebServerApplicationContext) new SpringApplicationBuilder(KnowviaApplication.class, FixturePages.class,
                FixtureVisualCapture.class)
                .profiles("local")
                .run("--server.port=0", "--spring.flyway.schemas=" + schema,
                        "--spring.datasource.hikari.schema=" + schema, "--knowvia.web-content.poll-delay-ms=80",
                        // 视频供应商调用使用离线单测；本处只测授权、排队和真实 SQL 预留规则。
                        "--knowvia.video.poll-delay-ms=3600000", "--knowvia.video.cloud.workspace=fixture",
                        "--knowvia.video.cloud.key=fixture-key", "--knowvia.video.cloud.allowance-seconds=180",
                        "--knowvia.video.cloud.test-pack-seconds=100",
                        "--knowvia.video.visual-poll-delay-ms=80",
                        "--knowvia.reading-assistance.poll-delay-ms=80", "--knowvia.model.deepseek-base-url=" + provider.base(),
                        "--knowvia.resource-questions.poll-delay-ms=80", "--knowvia.topic-questions.poll-delay-ms=80",
                        "--knowvia.model.openai-base-url=" + provider.base() + "openai/",
                        "--knowvia.model.vault-master-key=", "--knowvia.model.vault-key-file=" + temporaryFiles.resolve("vault.key"));
    }

    /** 隔离数据库与 HTTP 夹具端到端验证凭据、权限、故障与后台调用。 */
    private void verifyModelSettings(Client alice, Client bob, String bobWorkspace, JdbcClient jdbc) throws Exception {
        String settings = "/api/v1/me/workspace/model";
        String test = settings + "/test";
        assertThat(alice.post(settings, "{\"apiKey\":\"fixture-alpha\"}", false).statusCode()).isEqualTo(403);
        var saved = alice.post(settings, "{\"apiKey\":\"fixture-alpha\",\"workspaceId\":\"" + bobWorkspace + "\"}", true);
        assertThat(saved.statusCode()).isEqualTo(200);
        assertThat(saved.body()).doesNotContain("fixture-alpha");
        assertThat(json.readTree(alice.get(settings).body()).path("configured").asBoolean()).isTrue();
        assertThat(json.readTree(bob.get(settings).body()).path("configured").asBoolean()).isFalse();
        assertThat(json.readTree(alice.post(test, "", true).body()).path("connected").asBoolean()).isTrue();
        assertThat(bob.post(settings, "{\"apiKey\":\"fixture-beta\"}", true).statusCode()).isEqualTo(200);
        assertThat(alice.post(settings, "{\"apiKey\":\"fixture-invalid\"}", true).statusCode()).isEqualTo(200);
        assertThat(json.readTree(alice.post(test, "", true).body()).path("errorCode").asString()).isEqualTo("model_auth");
        assertThat(json.readTree(bob.post(test, "", true).body()).path("connected").asBoolean()).isTrue();
        var stored = jdbc.sql("SELECT encrypted_key FROM workspace_model_credential WHERE workspace_id=:space")
                .param("space", UUID.fromString(bobWorkspace)).query((row, index) -> row.getBytes(1)).single();
        assertThat(stored).hasSize("fixture-beta".length() + 28).isNotEqualTo("fixture-beta".getBytes(StandardCharsets.UTF_8));
        String base = "/api/v1/workspaces/" + bobWorkspace + "/resources";
        var item = bob.post(base, "{\"url\":\"https://example.test/byok\"}", true);
        assertThat(item.statusCode()).isEqualTo(201);
        String resource = base + "/" + json.readTree(item.body()).path("resource").path("id").asString();
        String version = awaitContent(bob, resource, "ready").path("bodyVersion").asString();
        String endpoint = resource + "/reading-assistance";
        // 复现旧版三次耗尽，确认升级后用户可以显式重试同一份资料。
        jdbc.sql("""
                INSERT INTO reading_assistance(workspace_id, resource_id, body_version, status, attempts, error_code)
                VALUES (:workspace, :resource, :version, 'failed', 3, 'invalid_output')
                """).param("workspace", UUID.fromString(bobWorkspace))
                .param("resource", UUID.fromString(resource.substring(resource.lastIndexOf('/') + 1)))
                .param("version", version).update();
        assertThat(awaitReading(bob, endpoint, "failed").path("canGenerate").asBoolean()).isTrue();
        assertThat(bob.post(endpoint, json.createObjectNode().put("bodyVersion", version).toString(), true).statusCode()).isEqualTo(200);
        assertThat(awaitReading(bob, endpoint, "ready").path("model").asString()).isEqualTo("fixture-bob-model");
        verifyProviderSwitch(bob, base, settings);
    }

    /** 连接与生成均走第二个协议夹具，刷新后仍有真实阶段及供应商重试时间。 */
    private void verifyProviderSwitch(Client bob, String base, String settings) throws Exception {
        String openai = "{\"provider\":\"openai\",\"model\":\"gpt-4.1-mini\",\"apiKey\":\"fixture-openai\"}";
        var switched = bob.post(settings, openai, true);
        assertThat(switched.statusCode()).isEqualTo(200);
        assertThat(json.readTree(switched.body()).path("model").asString()).isEqualTo("gpt-4.1-mini");
        assertThat(json.readTree(bob.post(settings + "/test?provider=openai", "", true).body()).path("connected").asBoolean()).isTrue();
        var item = bob.post(base, "{\"url\":\"https://example.test/second-provider\"}", true);
        assertThat(item.statusCode()).isEqualTo(201);
        String resource = base + "/" + json.readTree(item.body()).path("resource").path("id").asString();
        String version = awaitContent(bob, resource, "ready").path("bodyVersion").asString();
        String endpoint = resource + "/reading-assistance";
        String request = json.createObjectNode().put("bodyVersion", version).toString();
        assertThat(bob.post(endpoint, request, true).statusCode()).isEqualTo(200);
        var running = awaitReading(bob, endpoint, "running").path("progress");
        assertThat(running.path("provider").asString()).isEqualTo("openai");
        assertThat(running.path("startedAt").asString()).isNotBlank();

        // 切换默认值不改变运行中的模型，冷却结束后可以显式选择用哪家重试。
        assertThat(bob.post(settings, "{\"provider\":\"deepseek\"}", true).statusCode()).isEqualTo(200);
        var failed = awaitReading(bob, endpoint, "failed");
        assertThat(failed.path("errorCode").asString()).isEqualTo("model_rate_limit");
        assertThat(failed.path("progress").path("httpStatus").asInt()).isEqualTo(429);
        assertThat(bob.post(settings, "{\"provider\":\"openai\"}", true).statusCode()).isEqualTo(200);
        var cooling = awaitReading(bob, endpoint, "failed");
        assertThat(cooling.path("progress").path("retryAt").asString()).isNotBlank();
        assertThat(cooling.path("canGenerate").asBoolean()).isFalse();
        assertThat(json.readTree(bob.post(endpoint, request, true).body()).path("status").asString()).isEqualTo("failed");
        for (int attempt = 0; attempt < 30; attempt++) {
            if (json.readTree(bob.get(endpoint).body()).path("canGenerate").asBoolean()) break;
            Thread.sleep(150);
        }
        assertThat(bob.post(endpoint, request, true).statusCode()).isEqualTo(200);
        assertThat(awaitReading(bob, endpoint, "ready").path("model").asString()).isEqualTo("fixture-openai-result");
        assertThat(bob.post(settings, "{\"provider\":\"deepseek\"}", true).statusCode()).isEqualTo(200);
    }

    private static final class DeepSeekFixture implements AutoCloseable {
        private final HttpServer server;

        DeepSeekFixture() throws Exception {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/models", exchange -> {
                try (exchange) {
                    String auth = exchange.getRequestHeaders().getFirst("Authorization");
                    boolean accepted = "Bearer fixture-alpha".equals(auth) || "Bearer fixture-beta".equals(auth);
                    byte[] payload = "{\"data\":[{\"id\":\"deepseek-flash\"}]}".getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(accepted ? 200 : 401, payload.length);
                    exchange.getResponseBody().write(payload);
                }
            });
            server.createContext("/chat/completions", exchange -> {
                try (exchange) {
                    boolean accepted = "Bearer fixture-beta".equals(exchange.getRequestHeaders().getFirst("Authorization"));
                    var output = new ObjectMapper();
                    var request = output.readTree(exchange.getRequestBody());
                    var reply = output.createObjectNode().put("model", "fixture-bob-model");
                    var choice = reply.putArray("choices").addObject();
                    // 模拟默认思考耗尽输出与成功内容包含一条坏引用这两类真实接口形状。
                    boolean compact = "disabled".equals(request.path("thinking").path("type").asString());
                    choice.put("finish_reason", compact ? "stop" : "length");
                    choice.putObject("message").put("content", compact ? """
                            {"summary":"当前空间模型返回的梗概。","points":[{"text":"原文提取","paragraph":"1"},
                             {"text":"越界引用","paragraph":999}],"navigation":[]}
                            """ : "");
                    byte[] payload = output.writeValueAsBytes(reply);
                    exchange.sendResponseHeaders(accepted ? 200 : 401, payload.length);
                    exchange.getResponseBody().write(payload);
                }
            });
            server.createContext("/openai/models", exchange -> {
                try (exchange) {
                    boolean accepted = "Bearer fixture-openai".equals(exchange.getRequestHeaders().getFirst("Authorization"));
                    byte[] payload = "{\"data\":[{\"id\":\"gpt-4.1-mini\"}]}".getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(accepted ? 200 : 401, payload.length);
                    exchange.getResponseBody().write(payload);
                }
            });
            var openAiCalls = new AtomicInteger();
            server.createContext("/openai/chat/completions", exchange -> {
                try (exchange) {
                    var output = new ObjectMapper();
                    var request = output.readTree(exchange.getRequestBody());
                    boolean accepted = "Bearer fixture-openai".equals(exchange.getRequestHeaders().getFirst("Authorization"))
                            && request.has("max_completion_tokens") && !request.has("thinking");
                    if (accepted && openAiCalls.getAndIncrement() == 0) {
                        // 等待阶段可被真实 HTTP 客户端读到，之后返回官方形状的限流提示。
                        java.util.concurrent.locks.LockSupport.parkNanos(Duration.ofMillis(500).toNanos());
                        exchange.getResponseHeaders().set("Retry-After", "2");
                        byte[] payload = "{\"error\":{\"code\":\"rate_limit_exceeded\"}}".getBytes(StandardCharsets.UTF_8);
                        exchange.sendResponseHeaders(429, payload.length);
                        exchange.getResponseBody().write(payload);
                    } else {
                        var reply = output.createObjectNode().put("model", "fixture-openai-result");
                        reply.putArray("choices").addObject().putObject("message").put("content", """
                                {"summary":"第二个供应商结果。","points":[{"text":"阅读要点","paragraph":1}]}
                                """);
                        byte[] bytes = output.writeValueAsBytes(reply);
                        exchange.sendResponseHeaders(accepted ? 200 : 400, bytes.length);
                        exchange.getResponseBody().write(bytes);
                    }
                }
            });
            server.start();
        }

        String base() {
            return "http://127.0.0.1:" + server.getAddress().getPort() + "/";
        }

        @Override
        public void close() {
            server.stop(0);
        }
    }

    private void verifyLibraryIsolation(Client alice, Client bob, String aliceWorkspace, String bobWorkspace, JdbcClient jdbc)
            throws Exception {
        String own = "/api/v1/workspaces/" + aliceWorkspace;
        String other = "/api/v1/workspaces/" + bobWorkspace;
        String folder = createdId(alice.post(own + "/folders", "{\"name\":\"研究\"}", true));
        String otherFolder = createdId(bob.post(other + "/folders", "{\"name\":\"研究\"}", true));
        String parentBody = "{\"name\":\"子专题\",\"parentId\":\"%s\"}";
        createdId(alice.post(own + "/folders", parentBody.formatted(folder), true));
        assertThat(alice.post(own + "/folders", parentBody.formatted(otherFolder), true).statusCode()).isEqualTo(404);
        assertThat(alice.post(own + "/folders", "{\"name\":\"研究\"}", true).statusCode()).isEqualTo(409);
        assertThat(alice.get(other + "/folders").statusCode()).isEqualTo(404);
        assertThat(json.readTree(alice.get(own + "/folders").body()).size()).isEqualTo(2);

        String tag = createdId(alice.post(own + "/tags", "{\"name\":\"Java\"}", true));
        String otherTag = createdId(bob.post(other + "/tags", "{\"name\":\"Java\"}", true));
        assertThat(alice.post(own + "/tags", "{\"name\":\" java \"}", true).statusCode()).isEqualTo(409);
        assertThat(alice.get(other + "/tags").statusCode()).isEqualTo(404);
        assertThat(json.readTree(alice.get(own + "/tags").body()).size()).isEqualTo(1);

        String link = "{\"url\":\"https://EXAMPLE.test:443/article?q=1#start\",\"title\":\"原始标题\"}";
        var first = alice.post(own + "/resources", link, true);
        assertThat(first.statusCode()).isEqualTo(201);
        var result = json.readTree(first.body());
        assertThat(result.get("reused").asBoolean()).isFalse();
        var resource = result.get("resource");
        String resourceId = resource.get("id").asString();
        assertThat(resource.get("organizationStatus").asString()).isEqualTo("pending");

        var duplicate = alice.post(own + "/resources",
                "{\"url\":\"https://example.test/article?q=1#other\",\"title\":\"新标题\"}", true);
        assertThat(duplicate.statusCode()).isEqualTo(200);
        var reused = json.readTree(duplicate.body());
        assertThat(reused.get("reused").asBoolean()).isTrue();
        assertThat(reused.get("resource").get("id").asString()).isEqualTo(resourceId);
        assertThat(reused.get("resource").get("title").asString()).isEqualTo("原始标题");

        var bobSaved = bob.post(other + "/resources", link, true);
        assertThat(bobSaved.statusCode()).isEqualTo(201);
        String bobResourceId = json.readTree(bobSaved.body()).get("resource").get("id").asString();
        assertThat(bobResourceId).isNotEqualTo(resourceId);
        assertThat(alice.post(own + "/resources", "{\"url\":\"file:///tmp/test\"}", true).statusCode()).isEqualTo(400);

        String classification = own + "/resources/" + resourceId + "/classification";
        String request = "{\"version\":0,\"folderIds\":[\"%s\"],\"tagIds\":[\"%s\"]}";
        assertThat(alice.patch(classification, request.formatted(folder, otherTag)).statusCode()).isEqualTo(404);
        assertThat(alice.patch(classification, request.formatted(otherFolder, tag)).statusCode()).isEqualTo(404);
        assertThat(alice.patch(own + "/resources/" + bobResourceId + "/classification",
                request.formatted(folder, tag)).statusCode()).isEqualTo(404);
        var applied = alice.patch(classification, request.formatted(folder, tag));
        assertThat(applied.statusCode()).isEqualTo(200);
        var classified = json.readTree(applied.body());
        assertThat(classified.get("folderIds").get(0).asString()).isEqualTo(folder);
        assertThat(classified.get("tagIds").get(0).asString()).isEqualTo(tag);
        assertThat(classified.get("resource").get("organizationStatus").asString()).isEqualTo("pending");
        // 正式页面的筛选由数据库执行，同时拒绝其他空间的筛选条件。
        var filtered = alice.get(own + "/inbox?folderId=" + folder + "&tagId=" + tag);
        assertThat(filtered.statusCode()).isEqualTo(200);
        var filteredBody = json.readTree(filtered.body());
        assertThat(filteredBody.get("items").get(0).get("id").asString()).isEqualTo(resourceId);
        assertThat(filteredBody.get("inboxCount").asInt()).isEqualTo(1);
        assertThat(alice.get(own + "/inbox?tagId=" + otherTag).statusCode()).isEqualTo(404);
        assertThat(alice.get(own + "/resources?folderId=" + otherFolder).statusCode()).isEqualTo(404);
        assertThat(alice.patch(classification, request.formatted(folder, tag)).statusCode()).isEqualTo(409);

        var cleared = alice.patch(classification, "{\"version\":1,\"tagIds\":[]}");
        assertThat(cleared.statusCode()).isEqualTo(200);
        var updated = json.readTree(cleared.body());
        assertThat(updated.get("folderIds").get(0).asString()).isEqualTo(folder);
        assertThat(updated.get("tagIds").size()).isZero();
        verifyOrganization(alice, own, resourceId, folder, otherFolder, bobResourceId);
        verifyWebContent(alice, own, resourceId, bobResourceId, jdbc);
        verifyCloudTranscription(alice, bob, own, other, bobResourceId, jdbc);
        verifyVisualReport(alice, bob, own, jdbc);
        verifyReadingAssistance(alice, bob, own, resourceId, jdbc);
        String questionNote = verifyResourceQuestion(alice, bob, own, resourceId);
        verifyWorkspaceNotes(alice, bob, own, resourceId, jdbc);
        // 正文更新后，已保存的问答摘录保留原文及版本，避免跳错位置。
        var historical = json.readTree(alice.get(questionNote).body()).path("excerpts").path(0);
        assertThat(historical.path("currentSource").asBoolean()).isFalse();
        assertThat(historical.path("quote").asString()).isEqualTo("第一段");
        verifyWorkspaceSearch(alice, bob, own, other, resourceId, questionNote);
        verifyTopicQuestion(alice, bob, own, folder, resourceId, bobResourceId, jdbc);
        verifyDiscussionSnapshots(alice, bob, own, other, resourceId, bobResourceId);
    }

    /** 用户提供的评论独立落库，跨账号和跨资料均无法读取，导入失败不落半份快照。 */
    private void verifyDiscussionSnapshots(Client alice, Client bob, String own, String other,
                                           String resourceId, String otherResource) throws Exception {
        String path = own + "/resources/" + resourceId + "/discussion-snapshots";
        // 自动获取与手动导入使用相同授权。普通网页查询能力时不访问外站。
        assertThat(json.readTree(alice.get(path + "/capability").body()).path("source").asString()).isEqualTo("unsupported");
        assertThat(alice.post(path + "/fetch", "", true).statusCode()).isEqualTo(409);
        assertThat(bob.get(path + "/capability").statusCode()).isEqualTo(404);
        assertThat(bob.post(path + "/fetch", "", true).statusCode()).isEqualTo(404);
        String input = """
                {"source":"论坛","coverage":"complete","comments":[
                    {"id":"reply","parentId":"root","text":"  短回复  "},
                    {"id":"root","text":"讨论正文","author":"访客","url":"https://example.test/#root"}]}
                """;
        var imported = alice.post(path, input, true);
        assertThat(imported.statusCode()).isEqualTo(200);
        var saved = json.readTree(imported.body());
        assertThat(saved.path("reused").asBoolean()).isFalse();
        assertThat(saved.path("snapshot").path("commentCount").asInt()).isEqualTo(2);
        String id = saved.path("snapshot").path("id").asString();
        assertThat(alice.post(path, input, true).statusCode()).isEqualTo(200);
        var duplicate = json.readTree(alice.post(path, input, true).body());
        assertThat(duplicate.path("reused").asBoolean()).isTrue();
        assertThat(duplicate.path("snapshot").path("id").asString()).isEqualTo(id);

        String comments = path + "/" + id + "/comments";
        String preparation = path + "/" + id + "/preparation";
        assertThat(json.readTree(alice.get(preparation).body()).path("report").isNull()).isTrue();
        assertThat(bob.post(preparation, "", true).statusCode()).isEqualTo(404);
        assertThat(alice.post(preparation, "", false).statusCode()).isEqualTo(403);
        var preview = alice.post(preparation, "", true);
        assertThat(preview.statusCode()).isEqualTo(200);
        var report = json.readTree(preview.body()).path("report");
        assertThat(report.path("eligible").asInt()).isEqualTo(2);
        assertThat(report.path("eligibleReplies").asInt()).isEqualTo(1);
        assertThat(report.path("estimate").path("lowerTokens").asInt()).isPositive();
        assertThat(alice.post(preparation, "", true).body()).isEqualTo(preview.body());
        assertThat(alice.get(preparation).body()).isEqualTo(preview.body());
        var firstPage = json.readTree(alice.get(comments + "?limit=1").body());
        assertThat(firstPage.path("items").path(0).path("parentId").asString()).isEqualTo("root");
        assertThat(firstPage.path("items").path(0).path("text").asString()).isEqualTo("  短回复  ");
        var secondPage = json.readTree(alice.get(comments + "?after=" + firstPage.path("nextCursor").asInt()).body());
        assertThat(secondPage.path("items").path(0).path("id").asString()).isEqualTo("root");
        assertThat(secondPage.path("nextCursor").isNull()).isTrue();
        assertThat(bob.get(comments).statusCode()).isEqualTo(404);
        String bobPath = other + "/resources/" + otherResource + "/discussion-snapshots";
        assertThat(bob.get(bobPath + "/" + id + "/comments").statusCode()).isEqualTo(404);
        assertThat(bob.post(path, input, true).statusCode()).isEqualTo(404);
        assertThat(alice.post(path, input.replace("\"parentId\":\"root\"", "\"parentId\":\"reply\""), true)
                .statusCode()).isEqualTo(400);
        assertThat(alice.post(path, input.replace("https://example.test/#root", "javascript:alert(1)"), true)
                .statusCode()).isEqualTo(400);
        assertThat(json.readTree(alice.get(path).body()).path("items").size()).isEqualTo(1);
        assertThat(search(alice, own, "讨论正文", "all").size()).isZero();

        var next = alice.post(path, input.replace("讨论正文", "新一版正文"), true);
        assertThat(next.statusCode()).isEqualTo(200);
        var newer = json.readTree(alice.get(path + "?limit=1").body());
        assertThat(newer.path("items").path(0).path("id").asString()).isNotEqualTo(id);
        var older = json.readTree(alice.get(path + "?before=" + newer.path("nextCursor").asString()).body());
        assertThat(older.path("items").path(0).path("id").asString()).isEqualTo(id);
        assertThat(json.readTree(alice.get(comments + "?after=1").body()).path("items").path(0).path("text").asString())
                .isEqualTo("讨论正文");
    }

    /** 执行真正的后台任务，核对专题范围、重复提交和两个来源的证据。 */
    private void verifyTopicQuestion(Client alice, Client bob, String own, String folder,
                                     String first, String outside, JdbcClient jdbc) throws Exception {
        String endpoint = own + "/folders/" + folder + "/questions";
        var created = alice.post(own + "/resources",
                "{\"url\":\"https://example.test/extra-topic\",\"title\":\"比较资料\"}", true);
        assertThat(created.statusCode()).isEqualTo(201);
        String second = json.readTree(created.body()).path("resource").path("id").asString();
        String source = own + "/resources/" + second;
        awaitContent(alice, source, "ready");
        var ask = json.createObjectNode().put("id", UUID.randomUUID().toString()).put("question", "对比两篇文章");
        ask.putArray("resourceIds").add(first).add(outside);
        assertThat(alice.post(endpoint, ask.toString(), true).statusCode()).isEqualTo(404);
        assertThat(bob.get(endpoint).statusCode()).isEqualTo(404);
        ask.putArray("resourceIds").add(first).add(second);
        assertThat(alice.post(endpoint, ask.toString(), true).statusCode()).isEqualTo(404);
        assertThat(alice.patch(source + "/classification",
                "{\"version\":0,\"folderIds\":[\"%s\"]}".formatted(folder)).statusCode()).isEqualTo(200);
        assertThat(json.readTree(alice.get(endpoint + "/sources").body()).path("items").size()).isGreaterThanOrEqualTo(2);
        assertThat(alice.post(endpoint, ask.toString(), true).statusCode()).isEqualTo(200);
        assertThat(alice.post(endpoint, ask.toString(), true).statusCode()).isEqualTo(200);
        for (int attempt = 0; attempt < 60; attempt++) {
            var turns = json.readTree(alice.get(endpoint).body()).path("turns");
            assertThat(turns.size()).isEqualTo(1);
            var turn = turns.path(0);
            if ("ready".equals(turn.path("status").asString())) {
                var citations = turn.path("answer").path("citations");
                assertThat(citations.size()).isEqualTo(2);
                assertThat(citations.path(0).path("source").path("resourceId").asString()).isEqualTo(first);
                assertThat(citations.path(1).path("source").path("resourceId").asString()).isEqualTo(second);
                assertThat(citations.path(1).path("source").path("bodyVersion").asString()).hasSize(64);
                assertThat(turn.path("answer").path("insufficient").asBoolean()).isFalse();
                verifyTopicNote(alice, bob, own, folder, endpoint + "/" + turn.path("id").asString(), second, jdbc);
                return;
            }
            assertThat(turn.path("status").asString()).isIn("queued", "running");
            Thread.sleep(100);
        }
        throw new AssertionError("未观察到专题问答完成");
    }

    /** 专题草稿只读，显式保存后专题列表和全局搜索引用同一正式笔记。 */
    private void verifyTopicNote(Client alice, Client bob, String own, String folder, String question,
                                 String changedSource, JdbcClient jdbc) throws Exception {
        String listing = own + "/folders/" + folder + "/notes";
        String draft = question + "/note-draft";
        assertThat(alice.get(question).statusCode()).isEqualTo(200);
        var preview = alice.get(draft);
        assertThat(preview.statusCode()).isEqualTo(200);
        assertThat(json.readTree(preview.body()).path("folderName").asString()).isEqualTo("研究");
        assertThat(json.readTree(preview.body()).path("citations").size()).isEqualTo(2);
        assertThat(json.readTree(alice.get(listing).body()).size()).isZero();
        String input = json.createObjectNode().put("id", UUID.randomUUID().toString())
                .put("title", "专题问答验收笔记").put("markdown", "保存后索引验收").toString();
        assertThat(bob.get(draft).statusCode()).isEqualTo(404);
        assertThat(bob.get(listing).statusCode()).isEqualTo(404);
        assertThat(bob.post(draft, input, true).statusCode()).isEqualTo(404);
        // 仅改本次测试的正文，验证保存仍绑定问答当时的正文版本。
        jdbc.sql("UPDATE web_content SET body=body || '正文已修改' WHERE resource_id=:id")
                .param("id", UUID.fromString(changedSource)).update();
        var saved = alice.post(draft, input, true);
        assertThat(saved.statusCode()).isEqualTo(200);
        assertThat(alice.post(draft, input, true).body()).isEqualTo(saved.body());
        var note = json.readTree(saved.body());
        String id = note.path("id").asString();
        assertThat(note.path("folderId").asString()).isEqualTo(folder);
        var names = json.readTree(alice.get(listing).body());
        assertThat(names.size()).isEqualTo(1);
        assertThat(names.path(0).path("id").asString()).isEqualTo(id);
        assertThat(search(alice, own, "保存后索引验收", "note").path(0).path("id").asString()).isEqualTo(id);
        var detail = json.readTree(alice.get(own + "/notes/" + id).body());
        assertThat(detail.path("excerpts").size()).isEqualTo(2);
        var historical = StreamSupport.stream(detail.path("excerpts").spliterator(), false)
                .filter(item -> changedSource.equals(item.path("resourceId").asString())).findFirst().orElseThrow();
        assertThat(historical.path("currentSource").asBoolean()).isFalse();
        assertThat(historical.path("quote").asString()).isEqualTo("第二段");
    }

    /** 验证搜索读到最新正式笔记、网页正文片段和正确的空间边界。 */
    private void verifyWorkspaceSearch(Client alice, Client bob, String own, String other,
                                       String resourceId, String notePath) throws Exception {
        String noteId = notePath.substring(notePath.lastIndexOf('/') + 1);
        var initial = search(alice, own, "我的修改", "all");
        assertThat(initial.size()).isEqualTo(1);
        assertThat(initial.path(0).path("id").asString()).isEqualTo(noteId);
        assertThat(initial.path(0).path("kind").asString()).isEqualTo("note");
        var edit = json.createObjectNode().put("version", 1).put("title", "读后整理")
                .put("markdown", "已确认的 Git_100% 笔记");
        assertThat(alice.patch(notePath, edit.toString()).statusCode()).isEqualTo(200);
        assertThat(search(alice, own, "我的修改", "note").size()).isZero();
        var match = search(alice, own, "git_100%", "note");
        assertThat(match.size()).isEqualTo(1);
        assertThat(match.path(0).path("match").asString()).isEqualTo("Git_100%");
        assertThat(search(alice, own, "git_100%", "resource").size()).isZero();
        assertThat(search(alice, own, "gitX100%", "note").size()).isZero();
        var web = search(alice, own, "第一段", "resource");
        // 测试站的多个网页共享正文，按收藏 ID 核对所需的命中。
        var webpage = StreamSupport.stream(web.spliterator(), false)
                .filter(item -> resourceId.equals(item.path("id").asString())).findFirst().orElseThrow();
        assertThat(webpage.path("match").asString()).isEqualTo("第一段");
        assertThat(webpage.path("trailing").asString()).contains("网页正文");
        assertThat(bob.get(own + "/search?q=git").statusCode()).isEqualTo(404);
        assertThat(search(bob, other, "git_100%", "all").size()).isZero();
        assertThat(alice.get(own + "/search?q=%20").statusCode()).isEqualTo(400);
        assertThat(alice.get(own + "/search?q=git&type=unknown").statusCode()).isEqualTo(400);
    }

    private JsonNode search(Client client, String space, String keyword, String type) throws Exception {
        var response = client.get(space + "/search?q=" + URLEncoder.encode(keyword, StandardCharsets.UTF_8)
                + "&type=" + type);
        assertThat(response.statusCode()).isEqualTo(200);
        return json.readTree(response.body()).path("items");
    }

    /** 验证真实 PostgreSQL 下摘录追加、过期编辑和来源版本变化。 */
    private void verifyWorkspaceNotes(Client alice, Client bob, String own, String resourceId, JdbcClient jdbc) throws Exception {
        String source = own + "/resources/" + resourceId;
        String version = awaitContent(alice, source, "ready").path("bodyVersion").asString();
        var capture = json.createObjectNode().put("id", UUID.randomUUID().toString()).put("newTitle", "我的阅读笔记")
                .put("bodyVersion", version).put("paragraph", 1).put("quote", "伪造选段");
        assertThat(alice.post(source + "/note-excerpts", capture.toString(), true).statusCode()).isEqualTo(400);
        capture.put("quote", "第一段");
        assertThat(bob.post(source + "/note-excerpts", capture.toString(), true).statusCode()).isEqualTo(404);
        var first = alice.post(source + "/note-excerpts", capture.toString(), true);
        assertThat(first.statusCode()).isEqualTo(200);
        String noteId = json.readTree(first.body()).asString();
        assertThat(alice.post(source + "/note-excerpts", capture.toString(), true).body()).isEqualTo(first.body());
        String note = own + "/notes/" + noteId;
        assertThat(bob.get(note).statusCode()).isEqualTo(404);
        var before = json.readTree(alice.get(note).body());
        assertThat(before.path("excerpts").size()).isEqualTo(1);
        assertThat(before.path("excerpts").path(0).path("currentSource").asBoolean()).isTrue();
        var edit = json.createObjectNode().put("version", before.path("note").path("version").asLong())
                .put("title", "我的阅读笔记").put("markdown", "# 我的解读");
        capture.put("id", UUID.randomUUID().toString()).put("noteId", noteId).put("paragraph", 2).put("quote", "第二段");
        assertThat(alice.post(source + "/note-excerpts", capture.toString(), true).statusCode()).isEqualTo(200);
        assertThat(alice.patch(note, edit.toString()).statusCode()).isEqualTo(200);
        assertThat(alice.patch(note, edit.put("markdown", "过期编辑").toString()).statusCode()).isEqualTo(409);
        var saved = json.readTree(alice.get(note).body());
        assertThat(saved.path("note").path("markdown").asString()).isEqualTo("# 我的解读");
        assertThat(saved.path("excerpts").size()).isEqualTo(2);
        assertThat(json.readTree(alice.get(note + "/versions").body()).size()).isEqualTo(2);
        assertThat(json.readTree(alice.get(note + "/versions/1").body()).path("markdown").asString()).isEmpty();
        jdbc.sql("UPDATE web_content SET body=body || :suffix WHERE resource_id=:resource")
                .param("suffix", "正文变更").param("resource", UUID.fromString(resourceId)).update();
        var outdated = json.readTree(alice.get(note).body()).path("excerpts").path(0);
        assertThat(outdated.path("currentSource").asBoolean()).isFalse();
        assertThat(outdated.path("quote").asString()).isEqualTo("第一段");
    }

    /** 开启真实后台任务，检查选段、引文、重发和跨账号授权。 */
    private String verifyResourceQuestion(Client alice, Client bob, String own, String resourceId) throws Exception {
        String resource = own + "/resources/" + resourceId;
        String endpoint = resource + "/questions";
        String version = awaitContent(alice, resource, "ready").path("bodyVersion").asString();
        assertThat(bob.get(endpoint).statusCode()).isEqualTo(404);
        var input = json.createObjectNode().put("id", UUID.randomUUID().toString())
                .put("bodyVersion", version).put("question", "第一段说明什么？");
        var selection = input.putObject("selection").put("paragraph", 2).put("text", "第一段");
        assertThat(alice.post(endpoint, input.toString(), true).statusCode()).isEqualTo(400);
        selection.put("paragraph", 1);
        assertThat(bob.post(endpoint, input.toString(), true).statusCode()).isEqualTo(404);
        assertThat(alice.post(endpoint, input.toString(), true).statusCode()).isEqualTo(200);
        assertThat(alice.post(endpoint, input.toString(), true).statusCode()).isEqualTo(200);
        for (int attempt = 0; attempt < 60; attempt++) {
            var history = json.readTree(alice.get(endpoint).body()).path("turns");
            assertThat(history.size()).isEqualTo(1);
            var turn = history.path(0);
            if ("ready".equals(turn.path("status").asString())) {
                var citations = turn.path("answer").path("citations");
                assertThat(citations.size()).isEqualTo(1);
                assertThat(citations.path(0).path("quote").asString()).isEqualTo("第一段");
                assertThat(turn.path("selection").path("paragraph").asInt()).isEqualTo(1);
                return verifyQuestionNote(alice, bob, own, endpoint + "/" + turn.path("id").asString(), version);
            }
            Thread.sleep(100);
        }
        throw new AssertionError("未观察到单篇问答完成");
    }

    /** 草稿预览、显式保存和重试使用同一问答，引用始终取自数据库。 */
    private String verifyQuestionNote(Client alice, Client bob, String own, String question, String version) throws Exception {
        assertThat(alice.get(question).statusCode()).isEqualTo(200);
        assertThat(bob.get(question).statusCode()).isEqualTo(404);
        String draft = question + "/note-draft";
        String notesBefore = alice.get(own + "/notes").body();
        var previewResponse = alice.get(draft);
        assertThat(previewResponse.statusCode()).isEqualTo(200);
        var preview = json.readTree(previewResponse.body());
        assertThat(preview.path("title").asString()).isEqualTo("第一段说明什么？");
        assertThat(preview.path("markdown").asString()).contains("## 回答", "介绍处理过程", "> 第一段");
        assertThat(preview.path("historicalSource").asBoolean()).isFalse();
        assertThat(alice.get(own + "/notes").body()).isEqualTo(notesBefore);
        assertThat(bob.get(draft).statusCode()).isEqualTo(404);
        String input = json.createObjectNode().put("id", UUID.randomUUID().toString())
                .put("title", "读后整理").put("markdown", "# 我的修改").toString();
        assertThat(bob.post(draft, input, true).statusCode()).isEqualTo(404);
        var saved = alice.post(draft, input, true);
        assertThat(saved.statusCode()).isEqualTo(200);
        assertThat(alice.post(draft, input, true).body()).isEqualTo(saved.body());
        String notePath = own + "/notes/" + json.readTree(saved.body()).path("id").asString();
        var note = json.readTree(alice.get(notePath).body());
        assertThat(note.path("note").path("markdown").asString()).isEqualTo("# 我的修改");
        assertThat(json.readTree(alice.get(notePath + "/versions").body()).size()).isEqualTo(1);
        assertThat(note.path("excerpts").size()).isEqualTo(1);
        var excerpt = note.path("excerpts").path(0);
        assertThat(excerpt.path("quote").asString()).isEqualTo("第一段");
        assertThat(excerpt.path("paragraph").asInt()).isEqualTo(1);
        assertThat(excerpt.path("bodyVersion").asString()).isEqualTo(version);
        assertThat(excerpt.path("currentSource").asBoolean()).isTrue();
        return notePath;
    }

    /** 核对实际 API 的权限、重复提交、失败重试、版本变化和数据库回读。 */
    private void verifyReadingAssistance(Client alice, Client bob, String own, String resourceId, JdbcClient jdbc) throws Exception {
        String resource = own + "/resources/" + resourceId;
        String endpoint = resource + "/reading-assistance";
        String version = awaitContent(alice, resource, "ready").path("bodyVersion").asString();
        assertThat(version).hasSize(64);
        String request = json.createObjectNode().put("bodyVersion", version).toString();
        assertThat(bob.get(endpoint).statusCode()).isEqualTo(404);
        assertThat(bob.post(endpoint, request, true).statusCode()).isEqualTo(404);
        assertThat(alice.post(endpoint, request, false).statusCode()).isEqualTo(403);
        assertThat(alice.post(endpoint, request, true).statusCode()).isEqualTo(200);
        assertThat(awaitReading(alice, endpoint, "failed").path("errorCode").asString()).isEqualTo("model_rate_limit");
        assertThat(alice.post(endpoint, request, true).statusCode()).isEqualTo(200);
        var ready = awaitReading(alice, endpoint, "ready");
        assertThat(ready.path("model").asString()).isEqualTo("fixture-deepseek");
        assertThat(ready.path("result").path("points").path(0).path("paragraph").asInt()).isEqualTo(2);
        assertThat(ready.path("result").path("navigation").path(0).path("paragraph").asInt()).isEqualTo(1);
        assertThat(json.readTree(alice.get(endpoint).body())).isEqualTo(ready);
        assertThat(json.readTree(alice.post(endpoint, request, true).body())).isEqualTo(ready);
        assertThat(jdbc.sql("SELECT attempts FROM reading_assistance WHERE resource_id=:id")
                .param("id", UUID.fromString(resourceId)).query(Integer.class).single()).isEqualTo(2);
        // 只改隔离测试 schema 的正文，验证旧结果可读且不能授权发送新正文。
        jdbc.sql("UPDATE web_content SET body=body || E'\\n\\n' || :added, updated_at=now() WHERE resource_id=:id")
                .param("added", "新版附录").param("id", UUID.fromString(resourceId)).update();
        var outdated = awaitReading(alice, endpoint, "stale");
        assertThat(outdated.path("result")).isEqualTo(ready.path("result"));
        assertThat(alice.post(endpoint, request, true).statusCode()).isEqualTo(409);
        String newVersion = awaitContent(alice, resource, "ready").path("bodyVersion").asString();
        assertThat(alice.post(endpoint, json.createObjectNode().put("bodyVersion", newVersion).toString(), true)
                .statusCode()).isEqualTo(200);
        assertThat(awaitReading(alice, endpoint, "ready").path("currentBodyVersion").asString()).isEqualTo(newVersion);
    }

    private tools.jackson.databind.JsonNode awaitReading(Client client, String endpoint, String status) throws Exception {
        for (int attempt = 0; attempt < 80; attempt++) {
            var response = client.get(endpoint);
            assertThat(response.statusCode()).isEqualTo(200);
            var payload = json.readTree(response.body());
            if (payload.path("status").asString().equals(status)) return payload;
            Thread.sleep(100);
        }
        throw new AssertionError("未观察到阅读辅助状态：" + status);
    }

    /** 用可复现的站点响应跑真实异步领取、SQL 回写、重试和授权路径。 */
    private void verifyWebContent(Client alice, String own, String resourceId, String foreignId, JdbcClient jdbc) throws Exception {
        String source = own + "/resources/" + resourceId;
        var content = awaitContent(alice, source, "ready");
        assertThat(content.get("title").asString()).isEqualTo("测试网页");
        assertThat(content.get("body").asString()).contains("第一段", "第二段").doesNotContain("导航文字");
        // 模拟 V6 留下的正文，验证新版不会误报就绪，且重提取保持 ID、版本与分类。
        var before = json.readTree(alice.get(source).body());
        jdbc.sql("UPDATE web_content SET content_kind = NULL WHERE resource_id = :id")
                .param("id", UUID.fromString(resourceId)).update();
        var legacy = awaitContent(alice, source, "needs_refresh");
        assertThat(legacy.get("body").isNull()).isTrue();
        assertThat(alice.post(source + "/content/retry", "", true).statusCode()).isEqualTo(200);
        assertThat(awaitContent(alice, source, "ready").get("kind").asString()).isEqualTo("article");
        assertThat(json.readTree(alice.get(source).body())).isEqualTo(before);
        assertThat(alice.get(own + "/resources/" + foreignId + "/content").statusCode()).isEqualTo(404);
        assertThat(alice.post(own + "/resources/" + foreignId + "/content/retry", "", true).statusCode()).isEqualTo(404);
        var saved = alice.post(own + "/resources", "{\"url\":\"https://example.test/temporary\"}", true);
        assertThat(saved.statusCode()).isEqualTo(201);
        String retry = own + "/resources/" + json.readTree(saved.body()).get("resource").get("id").asString();
        var failed = awaitContent(alice, retry, "failed");
        assertThat(failed.get("retryable").asBoolean()).isTrue();
        // 旧版三次用尽且标记不可重试。导入另一资料后，旧条目仍支持开启新一轮。
        var failedResource = UUID.fromString(retry.substring(retry.lastIndexOf('/') + 1));
        jdbc.sql("UPDATE web_content SET attempts=3, retryable=false WHERE resource_id=:id").param("id", failedResource).update();
        var partial = alice.post(own + "/resources", "{\"url\":\"https://example.test/partial\"}", true);
        assertThat(partial.statusCode()).isEqualTo(201);
        String partialId = json.readTree(partial.body()).path("resource").path("id").asString();
        String partialPath = own + "/resources/" + partialId;
        var metadata = awaitContent(alice, partialPath, "metadata_ready");
        assertThat(metadata.path("title").asString()).isEqualTo("部分可用的资料");
        assertThat(metadata.path("sourceDescription").asString()).isEqualTo("可用的网页简介");
        assertThat(metadata.path("bodyVersion").isNull()).isTrue();
        assertThat(awaitContent(alice, retry, "failed").path("retryable").asBoolean()).isTrue();
        assertThat(json.readTree(alice.post(retry + "/content/retry", "", true).body()).path("status").asString()).isEqualTo("failed");
        jdbc.sql("UPDATE web_content SET retry_at=now()-interval '1 second' WHERE resource_id=:id").param("id", failedResource).update();
        assertThat(alice.post(retry + "/content/retry", "", true).statusCode()).isEqualTo(200);
        assertThat(awaitContent(alice, retry, "ready").get("body").asString()).contains("第一段");
        assertThat(json.readTree(alice.get(retry).body()).get("resource")
                .get("organizationStatus").asString()).isEqualTo("pending");
    }

    private tools.jackson.databind.JsonNode awaitContent(Client client, String resource, String status) throws Exception {
        for (int attempt = 0; attempt < 80; attempt++) {
            var response = client.get(resource + "/content");
            assertThat(response.statusCode()).isEqualTo(200);
            var payload = json.readTree(response.body());
            if (payload.get("status").asString().equals(status)) return payload;
            Thread.sleep(100);
        }
        throw new AssertionError("未观察到正文状态：" + status);
    }

    /** 验证分钟包隔离、同任务重复确认、确定失败释放和供应商结果未知时降级本机。 */
    private void verifyCloudTranscription(Client alice, Client bob, String own, String other, String foreignId,
                                          JdbcClient jdbc) throws Exception {
        var paths = new java.util.ArrayList<String>();
        for (String bv : List.of("BV1QUCCBDEAC", "BV1THKyzBER6")) {
            paths.add(prepareCloudQuote(alice, own, bv, jdbc));
        }
        var quote = awaitContent(alice, paths.getFirst(), "awaiting_transcription");
        assertThat(quote.path("videoDurationSeconds").asInt()).isEqualTo(75);
        assertThat(quote.path("videoCloudEnabled").asBoolean()).isTrue();
        String operation = "/content/video-transcription";
        String cloud = "{\"mode\":\"cloud\"}";
        assertThat(alice.post(own + "/resources/" + foreignId + operation, cloud, true).statusCode()).isEqualTo(404);
        assertThat(alice.post(paths.getFirst() + operation, cloud, false).statusCode()).isEqualTo(403);
        for (int attempt = 0; attempt < 2; attempt++) {
            var response = alice.post(paths.getFirst() + operation, cloud, true);
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(json.readTree(response.body()).path("videoMode").asString()).isEqualTo("cloud");
            assertThat(response.body()).doesNotContain("fixture-key");
        }
        assertPack(alice, paths.getFirst(), "queued", 25, 75, 0);
        assertThat(alice.post(paths.getLast() + operation, cloud, true).statusCode()).isEqualTo(429);
        String bobVideo = prepareCloudQuote(bob, other, "BV1QUCCBDEAC", jdbc);
        assertPack(bob, bobVideo, "awaiting_transcription", 100, 0, 0);
        assertThat(bob.post(bobVideo + operation, cloud, true).statusCode()).isEqualTo(200);
        FixtureMinutePack.settle(jdbc, resourceId(bobVideo), 24_500);
        assertPack(bob, bobVideo, "ready", 75, 0, 25);
        assertThat(bob.post(bobVideo + operation, cloud, true).statusCode()).isEqualTo(200);
        assertPack(bob, bobVideo, "ready", 75, 0, 25);

        FixtureMinutePack.fail(jdbc, resourceId(paths.getFirst()), "rejected", "video_cloud_failed");
        assertPack(alice, paths.getFirst(), "failed", 100, 0, 0);
        assertThat(alice.post(paths.getLast() + operation, cloud, true).statusCode()).isEqualTo(200);
        FixtureMinutePack.fail(jdbc, resourceId(paths.getLast()), "submitting", "video_cloud_submission_unknown");
        assertPack(alice, paths.getLast(), "failed", 25, 75, 0);
        jdbc.sql("UPDATE web_content SET retry_at=now() WHERE resource_id=:id")
                .param("id", UUID.fromString(resourceId(paths.getLast()))).update();
        assertThat(alice.post(paths.getLast() + operation, cloud, true).statusCode()).isEqualTo(409);
        assertThat(alice.post(paths.getLast() + "/content/retry", "", true).statusCode()).isEqualTo(200);
        assertPack(alice, paths.getLast(), "awaiting_transcription", 25, 75, 0);
        var local = alice.post(paths.getLast() + operation, "{\"mode\":\"local\"}", true);
        assertThat(local.statusCode()).isEqualTo(200);
        assertThat(json.readTree(local.body()).path("videoMode").asString()).isEqualTo("local");
        assertPack(alice, paths.getLast(), "queued", 100, 0, 0);
        assertThat(jdbc.sql("SELECT sum(video_cloud_unresolved_seconds) FROM web_content").query(Long.class).single())
                .isEqualTo(75L);

        // 空间余额仍独立，无法确认的供应商用量继续计入部署上限。
        jdbc.sql("UPDATE web_content SET retry_at=now() WHERE resource_id=:id")
                .param("id", UUID.fromString(resourceId(paths.getFirst()))).update();
        assertThat(alice.post(paths.getFirst() + operation, cloud, true).statusCode()).isEqualTo(200);
        String bobSecond = prepareCloudQuote(bob, other, "BV1THKyzBER6", jdbc);
        assertPack(bob, bobSecond, "awaiting_transcription", 75, 0, 25);
        assertThat(bob.post(bobSecond + operation, cloud, true).statusCode()).isEqualTo(429);
        FixtureMinutePack.fail(jdbc, resourceId(paths.getFirst()), null, "video_cloud_upload_policy");
        assertThat(bob.post(bobSecond + operation, cloud, true).statusCode()).isEqualTo(200);
    }

    private String prepareCloudQuote(Client account, String space, String bv, JdbcClient jdbc) throws Exception {
        var saved = account.post(space + "/resources", "{\"url\":\"https://www.bilibili.com/video/" + bv + "/\"}", true);
        assertThat(saved.statusCode()).isEqualTo(201);
        String id = json.readTree(saved.body()).path("resource").path("id").asString();
        jdbc.sql("""
                UPDATE web_content SET status='awaiting_transcription', content_kind='video', video_duration_seconds=75
                WHERE resource_id=:id
                """).param("id", UUID.fromString(id)).update();
        return space + "/resources/" + id;
    }

    private void assertPack(Client account, String resource, String status, int available, int reserved, int used) throws Exception {
        var balance = awaitContent(account, resource, status).path("videoAllowance");
        assertThat(balance.path("availableSeconds").asInt(-1)).isEqualTo(available);
        assertThat(balance.path("reservedSeconds").asInt(-1)).isEqualTo(reserved);
        assertThat(balance.path("usedSeconds").asInt(-1)).isEqualTo(used);
    }

    private static String resourceId(String path) {
        return path.substring(path.lastIndexOf('/') + 1);
    }

    /** 以真实租约、数据库和 HTTP 验证截图、源时间、跨账户拒绝和图文笔记草稿。 */
    private void verifyVisualReport(Client alice, Client bob, String own, JdbcClient jdbc) throws Exception {
        String url = "https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2";
        var saved = alice.post(own + "/resources", json.createObjectNode().put("url", url).toString(), true);
        assertThat(saved.statusCode()).isEqualTo(201);
        String id = json.readTree(saved.body()).path("resource").path("id").asString();
        jdbc.sql("""
                UPDATE web_content SET status='ready', content_kind='video', source_url=:url, body=:body
                WHERE resource_id=:id
                """).param("url", url).param("body", "[t=75] 终端显示部署成功。").param("id", UUID.fromString(id)).update();
        String resource = own + "/resources/" + id;
        String version = awaitContent(alice, resource, "ready").path("bodyVersion").asString();
        jdbc.sql("""
                INSERT INTO reading_assistance (workspace_id,resource_id,body_version,status,result)
                SELECT workspace_id,resource_id,:version,'ready',CAST(:result AS jsonb)
                FROM web_content WHERE resource_id=:id
                """).param("version", version).param("id", UUID.fromString(id)).param("result", """
                {"summary":"技术演示","points":[{"text":"部署结果","paragraph":1}],"navigation":[],"partial":false}
                """).update();
        String endpoint = resource + "/visual-report/" + version;
        assertThat(alice.post(endpoint, "{\"analyze\":false}", false).statusCode()).isEqualTo(403);
        assertThat(alice.post(endpoint, "{\"analyze\":false}", true).statusCode()).isEqualTo(200);
        JsonNode report = null;
        for (int attempt = 0; attempt < 40; attempt++) {
            var response = alice.get(endpoint);
            assertThat(response.statusCode()).isEqualTo(200);
            report = json.readTree(response.body());
            if ("ready".equals(report.path("status").asString())) break;
            Thread.sleep(100);
        }
        assertThat(report.path("status").asString()).isEqualTo("ready");
        var frame = report.path("frames").path(0);
        assertThat(frame.path("millis").asInt()).isEqualTo(75120);
        assertThat(frame.path("sourceUrl").asString()).isEqualTo(url + "&t=75");
        assertThat(frame.has("jpeg")).isFalse();
        var image = alice.get(endpoint + "/frames/0");
        assertThat(image.statusCode()).isEqualTo(200);
        assertThat(image.headers().firstValue("Content-Type")).contains("image/jpeg");
        assertThat(bob.get(endpoint + "/frames/0").statusCode()).isEqualTo(404);
        assertThat(alice.get(endpoint + "/frames/1").statusCode()).isEqualTo(404);
        var draft = alice.get(resource + "/video-summary/" + version + "/note-draft");
        assertThat(draft.statusCode()).isEqualTo(200);
        assertThat(json.readTree(draft.body()).path("markdown").asString())
                .contains("## 画面证据", endpoint + "/frames/0", url + "&t=75");
        assertThat(alice.post(endpoint, "{\"analyze\":false}", true).statusCode()).isEqualTo(200);
        assertThat(jdbc.sql("SELECT attempts FROM video_visual_report WHERE resource_id=:id")
                .param("id", UUID.fromString(id)).query(Integer.class).single()).isEqualTo(1);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixturePages {
        @Bean
        @Primary
        ChatModel fixtureModel() {
            // 首次模拟限流，重试返回可由网页真实段落校验的结构化结果。
            var calls = new AtomicInteger();
            return new ChatModel() {
                @Override
                public boolean configured() {
                    return true;
                }

                @Override
                public Reply generateJson(String instructions, String content) throws Failure {
                    if (instructions.contains("专题阅读助手")) {
                        return new Reply("""
                                {"answer":"两篇都介绍了提取过程。","citations":[
                                  {"source":1,"paragraph":1,"quote":"第一段"},
                                  {"source":2,"paragraph":2,"quote":"第二段"},
                                  {"source":3,"paragraph":1,"quote":"第一段"}]}
                                """, "fixture-topic-model");
                    }
                    if (instructions.contains("单篇资料的阅读助手")) {
                        return new Reply("""
                                {"answer":"介绍处理过程。","citations":[{"paragraph":1,"quote":"第一段"},
                                 {"paragraph":2,"quote":"虚构引文"}]}
                                """, "fixture-question-model");
                    }
                    if (calls.getAndIncrement() == 0) throw new Failure("model_rate_limit");
                    return new Reply("""
                            {"summary":"网页讲解正文提取及持久化。","points":[{"text":"解析文字显示在详情中","paragraph":2}],
                             "navigation":[{"text":"从第一段开始","paragraph":1}]}
                            """, "fixture-deepseek");
                }
            };
        }

        @Bean
        @Primary
        WebPageFetcher testFetcher() {
            var temporaryFailure = new AtomicBoolean(true);
            return uri -> {
                if (uri.getPath().equals("/temporary") && temporaryFailure.getAndSet(false)) {
                    throw new WebPageFetcher.RejectedPage("http_error");
                }
                if (uri.getPath().equals("/partial")) {
                    String partial = """
                            <title>部分可用的资料</title><meta name="description" content="可用的网页简介">
                            <meta property="og:type" content="article">
                            """;
                    return new WebPageFetcher.Page(uri, partial.getBytes(StandardCharsets.UTF_8), "UTF-8", "too_large");
                }
                String html = "<title>测试网页</title><nav>导航文字</nav><article><p>第一段：用于验证网页正文和持久化功能。"
                        + "</p><p>第二段：解析后的文本将在资料详情中显示。</p></article>";
                return new WebPageFetcher.Page(uri, html.getBytes(StandardCharsets.UTF_8), "UTF-8");
            };
        }
    }

    /** 核对服务端的可见性、幂等状态切换和坏批次不生效。 */
    private void verifyOrganization(Client alice, String own, String resourceId, String folder,
                                    String foreignFolder, String foreignResource) throws Exception {
        var inbox = json.readTree(alice.get(own + "/inbox").body());
        assertThat(inbox.get("inboxCount").asInt()).isEqualTo(1);
        assertThat(inbox.get("items").get(0).get("id").asString()).isEqualTo(resourceId);

        String resource = own + "/resources/" + resourceId;
        String complete = resource + "/complete-organization";
        var organized = alice.post(complete, "", true);
        assertThat(organized.statusCode()).isEqualTo(200);
        var organizedBody = json.readTree(organized.body());
        assertThat(organizedBody.get("changedCount").asInt()).isEqualTo(1);
        assertThat(organizedBody.get("inboxCount").asInt()).isZero();
        assertThat(organizedBody.get("item").get("folderIds").get(0).asString()).isEqualTo(folder);
        assertThat(json.readTree(alice.get(own + "/inbox").body()).get("items").size()).isZero();
        assertThat(json.readTree(alice.get(own + "/resources").body()).get("items").get(0).get("id").asString())
                .isEqualTo(resourceId);
        assertThat(json.readTree(alice.post(complete, "", true).body()).get("changedCount").asInt()).isZero();

        var reopened = alice.post(resource + "/return-to-inbox", "", true);
        assertThat(reopened.statusCode()).isEqualTo(200);
        var reopenedBody = json.readTree(reopened.body());
        assertThat(reopenedBody.get("inboxCount").asInt()).isEqualTo(1);
        assertThat(reopenedBody.get("item").get("resource").get("id").asString()).isEqualTo(resourceId);
        assertThat(reopenedBody.get("item").get("folderIds").get(0).asString()).isEqualTo(folder);
        assertThat(alice.get(own + "/inbox?cursor=" + foreignResource).statusCode()).isEqualTo(404);

        var extra = alice.post(own + "/resources", "{\"url\":\"https://example.test/extra\"}", true);
        assertThat(extra.statusCode()).isEqualTo(201);
        String extraId = json.readTree(extra.body()).get("resource").get("id").asString();
        var firstPage = json.readTree(alice.get(own + "/inbox?limit=1").body());
        assertThat(firstPage.get("inboxCount").asInt()).isEqualTo(2);
        String cursor = firstPage.get("nextCursor").asString();
        var secondPage = json.readTree(alice.get(own + "/inbox?limit=1&cursor=" + cursor).body());
        assertThat(firstPage.get("items").get(0).get("id").asString())
                .isNotEqualTo(secondPage.get("items").get(0).get("id").asString());

        String batch = own + "/resources/batch-complete-organization";
        String twoIds = "{\"resourceIds\":[\"%s\",\"%s\"]}";
        assertThat(alice.post(batch, twoIds.formatted(resourceId, foreignResource), true).statusCode()).isEqualTo(404);
        assertThat(alice.post(batch, twoIds.formatted(resourceId, UUID.randomUUID()), true).statusCode()).isEqualTo(404);
        String move = "{\"resourceIds\":[\"%s\"],\"destinationFolderId\":\"%s\"}";
        assertThat(alice.post(batch, move.formatted(extraId, foreignFolder), true).statusCode()).isEqualTo(404);
        assertThat(json.readTree(alice.get(own + "/inbox").body()).get("inboxCount").asInt()).isEqualTo(2);
        var applied = alice.post(batch, move.formatted(extraId, folder), true);
        assertThat(applied.statusCode()).isEqualTo(200);
        var result = json.readTree(applied.body());
        assertThat(result.get("selectedCount").asInt()).isEqualTo(1);
        assertThat(result.get("changedCount").asInt()).isEqualTo(1);
        var remaining = json.readTree(alice.get(own + "/inbox").body());
        assertThat(remaining.get("inboxCount").asInt()).isEqualTo(1);
        assertThat(remaining.get("items").get(0).get("id").asString()).isEqualTo(resourceId);
        var detail = json.readTree(alice.get(own + "/resources/" + extraId).body());
        assertThat(detail.get("folderIds").get(0).asString()).isEqualTo(folder);
        assertThat(json.readTree(alice.post(batch, move.formatted(extraId, folder), true).body())
                .get("changedCount").asInt()).isZero();
    }

    private String createdId(HttpResponse<String> response) {
        assertThat(response.statusCode()).isEqualTo(201);
        return json.readTree(response.body()).get("id").asString();
    }

    private String mailToken(String email) throws Exception {
        return mailToken(email, "");
    }

    private String mailToken(String email, String exclude) throws Exception {
        String mailpit = "http://127.0.0.1:" + System.getProperty("mailpit.web.port", "8025");
        try (var client = new Client(mailpit)) {
            for (int attempt = 0; attempt < 20; attempt++) {
                var search = client.get("/api/v1/search?query=to%3A" + email);
                assertThat(search.statusCode()).isEqualTo(200);
                for (var message : json.readTree(search.body()).get("messages")) {
                    var detail = client.get("/api/v1/message/" + message.get("ID").asString());
                    assertThat(detail.statusCode()).isEqualTo(200);
                    String token = match(LINK_TOKEN, json.readTree(detail.body()).get("Text").asString());
                    if (!token.equals(exclude)) return token;
                }
                Thread.sleep(200);
            }
        }
        throw new AssertionError("Mailpit did not receive the expected verification message");
    }

    private static String match(Pattern pattern, String input) {
        var matcher = pattern.matcher(input);
        assertThat(matcher.find()).isTrue();
        return matcher.group(1);
    }

    private static String credentials(String email) {
        return "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}";
    }

    private static String verification(String token) {
        return "{\"token\":\"" + token + "\"}";
    }

    private final class Client implements AutoCloseable {
        private final String origin;
        private final CookieManager cookies = new CookieManager();
        private final HttpClient client = HttpClient.newBuilder().cookieHandler(cookies).build();

        Client(String origin) {
            this.origin = origin;
        }

        String sessionId() {
            return cookies.getCookieStore().getCookies().stream()
                    .filter(cookie -> cookie.getName().equals("SESSION")).findFirst().orElseThrow().getValue();
        }

        HttpResponse<String> get(String path) throws Exception {
            return send(request(path));
        }

        HttpResponse<String> getWithSession(String path, String session) throws Exception {
            try (var replay = HttpClient.newHttpClient()) {
                return replay.send(request(path).header("Cookie", "SESSION=" + session).build(), HttpResponse.BodyHandlers.ofString());
            }
        }

        HttpResponse<String> post(String path, String body, boolean csrf) throws Exception {
            return write(path, body, csrf, "POST");
        }

        HttpResponse<String> patch(String path, String body) throws Exception {
            return write(path, body, true, "PATCH");
        }

        private HttpResponse<String> write(String path, String body, boolean csrf, String method) throws Exception {
            var request = request(path).header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(body));
            if (csrf) {
                var response = get("/api/v1/auth/csrf");
                assertThat(response.statusCode()).isEqualTo(200);
                var token = json.readTree(response.body());
                request.header(token.get("headerName").asString(), token.get("token").asString());
            }
            return send(request);
        }

        HttpResponse<String> form(String path, String body) throws Exception {
            return send(request(path).header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(body)));
        }

        private HttpRequest.Builder request(String path) {
            return HttpRequest.newBuilder(URI.create(origin + path)).timeout(Duration.ofSeconds(10));
        }

        private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }

        @Override
        public void close() {
            client.close();
        }
    }
}
