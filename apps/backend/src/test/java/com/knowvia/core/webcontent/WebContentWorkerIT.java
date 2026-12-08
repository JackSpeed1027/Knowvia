package com.knowvia.core.webcontent;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import com.knowvia.core.WorkerAcceptanceDatabase;
import com.knowvia.core.WorkerAcceptanceDatabase.Gate;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

/** 使用真实 PostgreSQL 验收网页提取的提交复用、租约与正文发布。 */
class WebContentWorkerIT {
    @Test
    void reusesExtractionAndRecoversAfterTheExpiredWorkersFailureIsRejected() throws Exception {
        var database = new WorkerAcceptanceDatabase();
        var firstCalls = new AtomicInteger();
        var secondCalls = new AtomicInteger();
        try (var tasks = Executors.newSingleThreadExecutor(); var firstGate = new Gate();
             var first = database.start(WebPageFetcher.class, url -> {
                 firstCalls.incrementAndGet();
                 firstGate.pause();
                 throw new WebPageFetcher.RejectedPage("http_error");
             });
             var second = database.start(WebPageFetcher.class, url -> {
                 secondCalls.incrementAndGet();
                 return new WebPageFetcher.Page(url, """
                         <title>接管后的正文</title><article>
                         <p>第一段记录接管工作进程如何从持久队列读取原始资料的地址。</p>
                         <p>第二段记录接管工作进程如何解析网页并把真实正文写回资料。</p>
                         </article>
                         """.getBytes(StandardCharsets.UTF_8), "UTF-8");
             })) {
            var jdbc = first.getBean(JdbcClient.class);
            var content = first.getBean(WebContentService.class);
            var otherContent = second.getBean(WebContentService.class);
            var workerA = new WebContentWorker(first.getBean(WebContentRepository.class),
                    first.getBean(WebPageFetcher.class), first.getBean(HtmlArticleParser.class));
            var workerB = new WebContentWorker(second.getBean(WebContentRepository.class),
                    second.getBean(WebPageFetcher.class), second.getBean(HtmlArticleParser.class));
            var space = database.createWorkspace(jdbc);
            var resource = database.createResource(jdbc, space);

            var queued = content.requestExtraction(space, resource);
            assertThat(queued.status()).isEqualTo("queued");
            assertThat(otherContent.requestExtraction(space, resource)).isEqualTo(queued);
            try (var lock = database.lockTask(first,
                    "SELECT resource_id FROM web_content WHERE resource_id=? FOR UPDATE", resource)) {
                tasks.submit(workerB::runOnce).get(10, TimeUnit.SECONDS);
                assertThat(secondCalls.get()).isZero();
            }
            var original = tasks.submit(workerA::runOnce);
            firstGate.awaitEntered();
            var live = claim(jdbc, resource);
            assertThat(live.attempts()).isEqualTo(1);
            assertThat(live.id()).isNotNull();
            assertThat(otherContent.requestExtraction(space, resource).status()).isEqualTo("fetching");
            workerB.runOnce();
            assertThat(secondCalls.get()).isZero();
            assertThat(claim(jdbc, resource)).isEqualTo(live);

            // 不变更领取标识，先验证租约过期本身就能拒绝旧 Worker 的失败回写。
            assertThat(jdbc.sql("""
                    UPDATE web_content SET lease_until=now()-interval '1 second'
                    WHERE workspace_id=:space AND resource_id=:id AND claim_id=:claim
                    """).param("space", space).param("id", resource).param("claim", live.id()).update()).isEqualTo(1);
            firstGate.close();
            original.get(10, TimeUnit.SECONDS);
            var expired = content.read(space, resource);
            assertThat(expired.status()).isEqualTo("fetching");
            assertThat(expired.errorCode()).isNull();
            assertThat(claim(jdbc, resource)).isEqualTo(live);

            workerB.runOnce();
            var ready = otherContent.read(space, resource);
            assertThat(ready.status()).isEqualTo("ready");
            assertThat(ready.title()).isEqualTo("接管后的正文");
            assertThat(ready.body()).contains("第一段记录", "第二段记录");
            assertThat(ready.errorCode()).isNull();
            assertThat(claim(jdbc, resource)).isEqualTo(new Claim(null, 2));
            assertThat(content.requestExtraction(space, resource)).isEqualTo(ready);
            workerA.runOnce();
            workerB.runOnce();
            assertThat(firstCalls.get()).isEqualTo(1);
            assertThat(secondCalls.get()).isEqualTo(1);
        }
    }

    private static Claim claim(JdbcClient jdbc, UUID resource) {
        return jdbc.sql("SELECT claim_id,attempts FROM web_content WHERE resource_id=:id").param("id", resource)
                .query((row, index) -> new Claim(row.getObject("claim_id", UUID.class), row.getInt("attempts"))).single();
    }

    private record Claim(UUID id, int attempts) {}
}