package com.knowvia.core.reading;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.knowvia.core.model.ChatModel;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

import static com.knowvia.core.reading.ResourceQuestions.*;

/** 参数化读写按空间和资料隔离。工作线程必须持有有效领取标识。 */
@Repository
class ResourceQuestionRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    ResourceQuestionRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    List<Turn> history(UUID workspace, UUID resource, UUID before) {
        return jdbc.sql("""
                SELECT q.* FROM resource_question q
                WHERE q.workspace_id=:space AND q.resource_id=:resource
                  AND (CAST(:before AS uuid) IS NULL OR (q.updated_at,q.id) <
                    (SELECT b.updated_at,b.id FROM resource_question b
                     WHERE b.workspace_id=:space AND b.resource_id=:resource AND b.id=:before))
                ORDER BY q.updated_at DESC,q.id DESC LIMIT 21
                """).param("space", workspace).param("resource", resource).param("before", before, java.sql.Types.OTHER)
                .query(this::turn).list();
    }

    Optional<Turn> find(UUID workspace, UUID resource, UUID id) {
        return jdbc.sql("""
                SELECT * FROM resource_question WHERE workspace_id=:space AND resource_id=:resource AND id=:id
                """).param("space", workspace).param("resource", resource).param("id", id).query(this::turn).optional();
    }

    void enqueue(UUID space, UUID resource, Request request, String question, Selection selection,
                 OffsetDateTime extractedAt, com.knowvia.core.model.WorkspaceModels.Choice choice) {
        // 相同请求 ID 或同一资料已在排队时只保留已有任务。正文变化后不能为旧页面新增任务。
        jdbc.sql("""
                INSERT INTO resource_question(workspace_id,resource_id,id,body_version,question,
                    selected_paragraph,selected_text,provider,model)
                SELECT workspace_id,resource_id,:id,:version,:question,:paragraph,:selection,:provider,:model
                FROM web_content WHERE workspace_id=:space AND resource_id=:resource
                    AND status='ready' AND updated_at=:extractedAt
                ON CONFLICT DO NOTHING
                """).param("space", space).param("resource", resource).param("id", request.id())
                .param("version", request.bodyVersion()).param("question", question).param("extractedAt", extractedAt)
                .param("paragraph", selection == null ? null : selection.paragraph(), java.sql.Types.INTEGER)
                .param("selection", selection == null ? null : selection.text(), java.sql.Types.VARCHAR)
                .param("provider", choice.provider()).param("model", choice.model()).update();
    }

    void expire() {
        jdbc.sql("""
                UPDATE resource_question SET status='failed',error_code='worker_interrupted',claim_id=NULL,
                    lease_until=NULL,updated_at=now()
                WHERE status='running' AND lease_until<=now() AND attempts>=3
                """).update();
    }

    void retry(UUID space, UUID resource, UUID id, OffsetDateTime extractedAt,
               com.knowvia.core.model.WorkspaceModels.Choice choice) {
        // 保留原问题与定位。重试只在失败、正文未变、冷却结束且仍有尝试次数时入队。
        jdbc.sql("""
                UPDATE resource_question q SET status='queued',provider=:provider,model=:model,
                    error_code=NULL,retry_at=NULL,updated_at=now()
                FROM web_content w WHERE q.workspace_id=:space AND q.resource_id=:resource AND q.id=:id
                    AND (w.workspace_id,w.resource_id)=(q.workspace_id,q.resource_id)
                    AND w.status='ready' AND w.updated_at=:extractedAt
                    AND q.status='failed' AND q.attempts<3 AND (q.retry_at IS NULL OR q.retry_at<=now())
                """).param("space", space).param("resource", resource).param("id", id).param("extractedAt", extractedAt)
                .param("provider", choice.provider()).param("model", choice.model()).update();
    }

    Optional<Job> claim() {
        // 领取与回写均是短 SQL 操作。模型网络调用不占用事务。
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT workspace_id,resource_id,id FROM resource_question
                    WHERE attempts<3 AND (status='queued' OR (status='running' AND lease_until<=now()))
                    ORDER BY updated_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                UPDATE resource_question q SET status='running',attempts=attempts+1,claim_id=:claim,
                    lease_until=now()+interval '2 minutes',updated_at=now()
                FROM candidate c WHERE (q.workspace_id,q.resource_id,q.id)=(c.workspace_id,c.resource_id,c.id)
                RETURNING q.*
                """).param("claim", UUID.randomUUID()).query((row, index) -> new Job(
                    row.getObject("workspace_id", UUID.class), row.getObject("resource_id", UUID.class),
                    row.getObject("claim_id", UUID.class), turn(row,index))).optional();
    }

    void finish(Job job, Answer answer, String actualModel, ChatModel.Failure failure) {
        jdbc.sql("""
                UPDATE resource_question SET status=:status,claim_id=NULL,lease_until=NULL,answer=CAST(:answer AS jsonb),
                    model=COALESCE(:actualModel,model),error_code=:error,
                    retry_at=now()+CAST(:delay AS integer)*interval '1 second',updated_at=now()
                WHERE workspace_id=:space AND resource_id=:resource AND id=:id AND claim_id=:claim AND lease_until>now()
                """).param("space", job.workspace()).param("resource", job.resource()).param("id", job.turn().id())
                .param("claim", job.claim()).param("status", failure == null ? "ready" : "failed")
                .param("answer", answer == null ? null : json.writeValueAsString(answer), java.sql.Types.VARCHAR)
                .param("actualModel", actualModel == null || actualModel.isBlank() ? null : actualModel, java.sql.Types.VARCHAR)
                .param("error", failure == null ? null : failure.code(), java.sql.Types.VARCHAR)
                .param("delay", failure == null ? null : failure.retryAfterSeconds(), java.sql.Types.INTEGER).update();
    }

    private Turn turn(java.sql.ResultSet row, int index) throws java.sql.SQLException {
        Integer paragraph = row.getObject("selected_paragraph", Integer.class);
        String answer = row.getString("answer");
        return new Turn(row.getObject("id", UUID.class), row.getString("body_version"), row.getString("question"),
                paragraph == null ? null : new Selection(paragraph, row.getString("selected_text")),
                row.getString("provider"), row.getString("model"), row.getString("status"),
                answer == null ? null : json.readValue(answer, Answer.class), row.getString("error_code"),
                row.getObject("created_at", OffsetDateTime.class), row.getObject("updated_at", OffsetDateTime.class),
                row.getObject("retry_at", OffsetDateTime.class), row.getInt("attempts") < 3);
    }

    record Job(UUID workspace, UUID resource, UUID claim, Turn turn) {}
}
