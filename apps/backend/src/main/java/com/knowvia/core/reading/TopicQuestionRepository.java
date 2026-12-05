package com.knowvia.core.reading;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import static com.knowvia.core.reading.TopicQuestions.*;

/** 按空间和专题检索任务与资料。工作进程通过短事务领取任务。 */
@Repository
class TopicQuestionRepository {
    private static final TypeReference<List<Source>> SOURCES = new TypeReference<>() {};
    private static final String READY_SOURCES = """
            SELECT r.id, CASE WHEN r.title LIKE 'http%' THEN coalesce(w.title,r.title) ELSE r.title END AS title
            FROM resource_folder f
            JOIN resource r ON (r.workspace_id,r.id)=(f.workspace_id,f.resource_id)
            JOIN web_content w ON (w.workspace_id,w.resource_id)=(r.workspace_id,r.id)
            WHERE f.workspace_id=:space AND f.folder_id=:folder AND w.status='ready' AND w.body IS NOT NULL
            """;
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    TopicQuestionRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    boolean folderExists(UUID space, UUID folder) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM folder WHERE workspace_id=:space AND id=:folder)")
                .param("space", space).param("folder", folder).query(Boolean.class).single();
    }

    Optional<String> folderName(UUID space, UUID folder) {
        return jdbc.sql("SELECT name FROM folder WHERE workspace_id=:space AND id=:folder")
                .param("space", space).param("folder", folder).query(String.class).optional();
    }

    List<Option> options(UUID space, UUID folder, int limit) {
        return jdbc.sql(READY_SOURCES + " ORDER BY r.created_at DESC,r.id LIMIT :limit")
                .param("space", space).param("folder", folder).param("limit", limit)
                .query(this::option).list();
    }

    Optional<Option> source(UUID space, UUID folder, UUID resource) {
        return jdbc.sql(READY_SOURCES + " AND r.id=:resource")
                .param("space", space).param("folder", folder).param("resource", resource).query(this::option).optional();
    }

    List<Turn> history(UUID space, UUID folder, UUID before) {
        // 较早的问题重试后回到首屏，关闭并重开页面也能看到正在运行的任务。
        return jdbc.sql("""
                SELECT q.* FROM topic_question q WHERE workspace_id=:space AND folder_id=:folder
                AND (CAST(:before AS uuid) IS NULL OR (q.updated_at,q.id) <
                    (SELECT b.updated_at,b.id FROM topic_question b
                     WHERE b.workspace_id=:space AND b.folder_id=:folder AND b.id=:before))
                ORDER BY q.updated_at DESC,q.id DESC LIMIT 21
                """).param("space", space).param("folder", folder).param("before", before, Types.OTHER)
                .query(this::turn).list();
    }

    Optional<Turn> find(UUID space, UUID folder, UUID id) {
        return jdbc.sql("SELECT * FROM topic_question WHERE workspace_id=:space AND folder_id=:folder AND id=:id")
                .param("space", space).param("folder", folder).param("id", id).query(this::turn).optional();
    }

    void enqueue(UUID space, UUID folder, Request request, List<Source> sources, WorkspaceModels.Choice choice) {
        // 唯一约束同时保证重发幂等及同一专题只有一条活跃任务。
        jdbc.sql("""
                INSERT INTO topic_question(workspace_id,folder_id,id,question,sources,provider,model)
                VALUES (:space,:folder,:id,:question,CAST(:sources AS jsonb),:provider,:model)
                ON CONFLICT DO NOTHING
                """).param("space", space).param("folder", folder).param("id", request.id())
                .param("question", request.question().strip()).param("sources", json.writeValueAsString(sources))
                .param("provider", choice.provider()).param("model", choice.model()).update();
    }

    void retry(UUID space, UUID folder, UUID id) {
        jdbc.sql("""
                UPDATE topic_question SET status='queued',error_code=NULL,retry_at=NULL,updated_at=now()
                WHERE workspace_id=:space AND folder_id=:folder AND id=:id AND status='failed'
                    AND attempts<3 AND (retry_at IS NULL OR retry_at<=now())
                """).param("space", space).param("folder", folder).param("id", id).update();
    }

    void expire() {
        jdbc.sql("""
                UPDATE topic_question SET status='failed',error_code='worker_interrupted',
                    claim_id=NULL,lease_until=NULL,updated_at=now()
                WHERE status='running' AND lease_until<=now() AND attempts>=3
                """).update();
    }

    Optional<Job> claim() {
        // 租约过期后可接管，同一条记录只能由当前持有者在有效期内写回。
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT workspace_id,folder_id,id FROM topic_question
                    WHERE attempts<3 AND (status='queued' OR (status='running' AND lease_until<=now()))
                    ORDER BY updated_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                UPDATE topic_question q SET status='running',attempts=attempts+1,claim_id=:claim,
                    lease_until=now()+interval '2 minutes',updated_at=now()
                FROM candidate c WHERE (q.workspace_id,q.folder_id,q.id)=(c.workspace_id,c.folder_id,c.id)
                RETURNING q.*
                """).param("claim", UUID.randomUUID()).query((row, index) -> new Job(
                    row.getObject("workspace_id", UUID.class), row.getObject("folder_id", UUID.class),
                    row.getObject("claim_id", UUID.class), turn(row, index))).optional();
    }

    void finish(Job job, Answer answer, String actualModel, ChatModel.Failure failure) {
        jdbc.sql("""
                UPDATE topic_question SET status=:status,claim_id=NULL,lease_until=NULL,answer=CAST(:answer AS jsonb),
                    model=COALESCE(:actualModel,model),error_code=:error,
                    retry_at=now()+CAST(:delay AS integer)*interval '1 second',updated_at=now()
                WHERE workspace_id=:space AND folder_id=:folder AND id=:id AND claim_id=:claim AND lease_until>now()
                """).param("space", job.space()).param("folder", job.folder()).param("id", job.turn().id())
                .param("claim", job.claim()).param("status", failure == null ? "ready" : "failed")
                .param("answer", answer == null ? null : json.writeValueAsString(answer), Types.VARCHAR)
                .param("actualModel", actualModel == null || actualModel.isBlank() ? null : actualModel, Types.VARCHAR)
                .param("error", failure == null ? null : failure.code(), Types.VARCHAR)
                .param("delay", failure == null ? null : failure.retryAfterSeconds(), Types.INTEGER).update();
    }

    private Option option(ResultSet row, int index) throws SQLException {
        return new Option(row.getObject("id", UUID.class), row.getString("title"));
    }

    private Turn turn(ResultSet row, int index) throws SQLException {
        String answer = row.getString("answer");
        return new Turn(row.getObject("id", UUID.class), row.getString("question"),
                json.readValue(row.getString("sources"), SOURCES), row.getString("provider"), row.getString("model"),
                row.getString("status"), answer == null ? null : json.readValue(answer, Answer.class),
                row.getString("error_code"), row.getObject("created_at", OffsetDateTime.class),
                row.getObject("retry_at", OffsetDateTime.class), row.getInt("attempts") < 3);
    }

    record Job(UUID space, UUID folder, UUID claim, Turn turn) {}
}
