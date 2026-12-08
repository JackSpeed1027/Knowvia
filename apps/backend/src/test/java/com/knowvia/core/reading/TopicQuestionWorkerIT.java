package com.knowvia.core.reading;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import com.knowvia.core.WorkerAcceptanceDatabase;
import com.knowvia.core.WorkerAcceptanceDatabase.Gate;
import com.knowvia.core.model.ChatModel;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

/** 使用真实 PostgreSQL 验收专题任务的提交、竞争领取与故障恢复。 */
class TopicQuestionWorkerIT {
    @Test
    void reusesConcurrentSubmissionsAndFencesThePreviousWorkerAfterTakeover() throws Exception {
        var database = new WorkerAcceptanceDatabase();
        var firstCalls = new AtomicInteger();
        var secondCalls = new AtomicInteger();
        try (var tasks = Executors.newFixedThreadPool(2); var firstGate = new Gate(); var secondGate = new Gate();
             var first = database.start(ChatModel.class, model(firstCalls, firstGate, "旧领取者的回答", "old-model"));
             var second = database.start(ChatModel.class, model(secondCalls, secondGate, "接管者的回答", "new-model"))) {
            var jdbc = first.getBean(JdbcClient.class);
            var questions = first.getBean(TopicQuestions.class);
            var otherQuestions = second.getBean(TopicQuestions.class);
            var workerA = new TopicQuestionWorker(questions);
            var workerB = new TopicQuestionWorker(otherQuestions);
            var space = database.createWorkspace(jdbc);
            var folder = UUID.randomUUID();
            jdbc.sql("INSERT INTO folder(id,workspace_id,name) VALUES (:id,:space,'测试专题')")
                    .param("id", folder).param("space", space).update();
            var request = new TopicQuestions.Request(UUID.randomUUID(), "两份资料的共同点？",
                    List.of(addSource(database, jdbc, space, folder), addSource(database, jdbc, space, folder)));

            // 两个提交用独立连接，携带相同客户端 ID 并同时进入真实入队逻辑。
            var submit = new CyclicBarrier(2);
            var firstSubmit = tasks.submit(() -> {
                submit.await(10, TimeUnit.SECONDS);
                return questions.ask(space, folder, request);
            });
            var secondSubmit = tasks.submit(() -> {
                submit.await(10, TimeUnit.SECONDS);
                return otherQuestions.ask(space, folder, request);
            });
            var queued = firstSubmit.get(10, TimeUnit.SECONDS);
            assertThat(queued.status()).isEqualTo("queued");
            assertThat(secondSubmit.get(10, TimeUnit.SECONDS)).isEqualTo(queued);
            assertThat(questions.history(space, folder, null).turns()).containsExactly(queued);

            try (var lock = database.lockTask(first, "SELECT id FROM topic_question WHERE id=? FOR UPDATE", request.id())) {
                tasks.submit(workerB::work).get(10, TimeUnit.SECONDS);
                assertThat(secondCalls.get()).isZero();
            }
            var original = tasks.submit(workerA::work);
            firstGate.awaitEntered();
            var live = claim(jdbc, request.id());
            assertThat(live.attempts()).isEqualTo(1);
            assertThat(live.id()).isNotNull();
            workerB.work();
            assertThat(secondCalls.get()).isZero();
            assertThat(claim(jdbc, request.id())).isEqualTo(live);

            // 只将 A 的测试租约拨到数据库当前时间之前，保留其领取标识，模拟失联。
            assertThat(jdbc.sql("""
                    UPDATE topic_question SET lease_until=now()-interval '1 second'
                    WHERE workspace_id=:space AND folder_id=:folder AND id=:id AND claim_id=:claim
                    """).param("space", space).param("folder", folder).param("id", request.id())
                    .param("claim", live.id()).update()).isEqualTo(1);
            var replacement = tasks.submit(workerB::work);
            secondGate.awaitEntered();
            var recovered = claim(jdbc, request.id());
            assertThat(recovered.attempts()).isEqualTo(2);
            assertThat(recovered.id()).isNotNull().isNotEqualTo(live.id());

            firstGate.close();
            original.get(10, TimeUnit.SECONDS);
            // A 已尝试回写，此时 B 仍持有租约，必须继续显示正在运行且无旧答案。
            var running = questions.get(space, folder, request.id());
            assertThat(running.status()).isEqualTo("running");
            assertThat(running.answer()).isNull();
            assertThat(running.errorCode()).isNull();
            assertThat(claim(jdbc, request.id())).isEqualTo(recovered);

            secondGate.close();
            replacement.get(10, TimeUnit.SECONDS);
            var ready = otherQuestions.get(space, folder, request.id());
            assertThat(ready.status()).isEqualTo("ready");
            assertThat(ready.model()).isEqualTo("new-model");
            assertThat(ready.answer().text()).isEqualTo("接管者的回答");
            assertThat(ready.answer().citations()).extracting(citation -> citation.source().resourceId())
                    .containsExactlyElementsOf(request.resourceIds());
            assertThat(ready.answer().insufficient()).isFalse();
            assertThat(claim(jdbc, request.id())).isEqualTo(new Claim(null, 2));
            assertThat(otherQuestions.ask(space, folder, request)).isEqualTo(ready);
            assertThat(questions.history(space, folder, null).turns()).containsExactly(ready);
            workerA.work();
            workerB.work();
            assertThat(firstCalls.get()).isEqualTo(1);
            assertThat(secondCalls.get()).isEqualTo(1);
        }
    }

    private static UUID addSource(WorkerAcceptanceDatabase database, JdbcClient jdbc, UUID space, UUID folder) {
        var id = database.createResource(jdbc, space);
        // 给定两篇已经提取的正文，让验收从专题问答的入队和版本校验开始。
        jdbc.sql("INSERT INTO resource_folder(workspace_id,folder_id,resource_id) VALUES (:space,:folder,:id)")
                .param("space", space).param("folder", folder).param("id", id).update();
        jdbc.sql("""
                INSERT INTO web_content(workspace_id,resource_id,status,content_kind,body)
                VALUES (:space,:id,'ready','article','验收正文包含共同证据。')
                """).param("space", space).param("id", id).update();
        return id;
    }

    private static ChatModel model(AtomicInteger calls, Gate gate, String answer, String model) {
        return new ChatModel() {
            @Override
            public boolean configured() {
                return true;
            }

            @Override
            public Reply generateJson(String instructions, String content) {
                calls.incrementAndGet();
                gate.pause();
                // 两个答案都可以通过真实的逐字引文核验，便于发现旧领取者错误覆盖。
                return new Reply("""
                        {"answer":"%s","citations":[
                            {"source":1,"paragraph":1,"quote":"共同证据"},
                            {"source":2,"paragraph":1,"quote":"共同证据"}]}
                        """.formatted(answer), model);
            }
        };
    }

    private static Claim claim(JdbcClient jdbc, UUID id) {
        return jdbc.sql("SELECT claim_id,attempts FROM topic_question WHERE id=:id").param("id", id)
                .query((row, index) -> new Claim(row.getObject("claim_id", UUID.class), row.getInt("attempts"))).single();
    }

    private record Claim(UUID id, int attempts) {}
}