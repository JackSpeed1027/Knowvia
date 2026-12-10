package com.knowvia.core.reading;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels.Choice;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

/** 阅读辅助的持久化边界。用户操作限定在已授权空间，工作线程只按有效领取标识回写。 */
@Repository
class ReadingAssistanceRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    ReadingAssistanceRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    Optional<Saved> find(UUID workspace, UUID resource) {
        return jdbc.sql("""
                SELECT body_version, status, attempts, result, provider_model, error_code, provider, requested_model,
                       phase, started_at, updated_at, error_http_status, retry_at
                FROM reading_assistance WHERE workspace_id=:space AND resource_id=:resource
                """).param("space", workspace).param("resource", resource)
                .query((row, index) -> {
                    String result = row.getString("result");
                    return new Saved(row.getString("body_version"), row.getString("status"), row.getInt("attempts"),
                            result == null ? null : json.readValue(result, ReadingAssistanceService.Result.class),
                            row.getString("provider_model"), row.getString("error_code"), row.getString("provider"),
                            row.getString("requested_model"), row.getString("phase"), row.getObject("started_at", OffsetDateTime.class),
                            row.getObject("updated_at", OffsetDateTime.class), row.getObject("error_http_status", Integer.class),
                            row.getObject("retry_at", OffsetDateTime.class));
                }).optional();
    }

    void enqueue(UUID workspace, UUID resource, String version, OffsetDateTime extractedAt, Choice choice) {
        // 只用用户刚读到的提取版本入队。重复点击复用同版排队、运行和已完成的任务。
        jdbc.sql("""
                INSERT INTO reading_assistance (workspace_id, resource_id, body_version, status, provider, requested_model)
                SELECT workspace_id, resource_id, :version, 'queued', :provider, :model FROM web_content
                WHERE workspace_id=:space AND resource_id=:resource AND updated_at=:extractedAt AND status='ready'
                ON CONFLICT (resource_id) DO UPDATE SET
                    body_version=excluded.body_version, status='queued', provider=excluded.provider, requested_model=excluded.requested_model,
                    attempts=CASE WHEN reading_assistance.body_version=excluded.body_version
                                  AND reading_assistance.error_code IS DISTINCT FROM 'invalid_output'
                                  AND (reading_assistance.provider IS NULL OR
                                    (reading_assistance.provider, reading_assistance.requested_model) IS NOT DISTINCT FROM
                                    (excluded.provider, excluded.requested_model))
                                  THEN reading_assistance.attempts ELSE 0 END,
                    claim_id=NULL, lease_until=NULL, result=NULL, provider_model=NULL, error_code=NULL, updated_at=now(),
                    started_at=NULL, phase=NULL, retry_at=NULL, error_http_status=NULL
                WHERE reading_assistance.workspace_id=excluded.workspace_id AND
                    (reading_assistance.body_version<>excluded.body_version OR
                     (reading_assistance.status='failed' AND
                      (reading_assistance.attempts<3 OR reading_assistance.error_code='invalid_output') AND
                      (reading_assistance.retry_at IS NULL OR reading_assistance.retry_at<=now())) OR
                     (reading_assistance.status='failed' AND reading_assistance.provider IS NOT NULL AND
                      (reading_assistance.provider, reading_assistance.requested_model) IS DISTINCT FROM
                      (excluded.provider, excluded.requested_model)))
                """).param("space", workspace).param("resource", resource)
                .param("version", version).param("extractedAt", extractedAt)
                .param("provider", choice.provider()).param("model", choice.model()).update();
    }

    Optional<Job> claim() {
        // 独立 SQL 语句原子领单，事务不会跨越网络调用。进程异常时其他工作线程可重领。
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT resource_id FROM reading_assistance
                    WHERE attempts<3 AND (status='queued' OR (status='running' AND lease_until<=now()))
                    ORDER BY updated_at, resource_id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                UPDATE reading_assistance a SET status='running', attempts=attempts+1, claim_id=:claim,
                    phase='preparing', started_at=COALESCE(started_at, now()),
                    lease_until=now()+interval '2 minutes', updated_at=now()
                FROM candidate c WHERE a.resource_id=c.resource_id
                RETURNING a.workspace_id, a.resource_id, a.body_version, a.claim_id, a.provider, a.requested_model
                """).param("claim", UUID.randomUUID())
                .query((row, index) -> new Job(row.getObject("workspace_id", UUID.class),
                        row.getObject("resource_id", UUID.class), row.getString("body_version"),
                        row.getObject("claim_id", UUID.class), row.getString("provider"), row.getString("requested_model"))).optional();
    }

    void expireExhaustedClaims() {
        jdbc.sql("""
                UPDATE reading_assistance SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code='worker_interrupted', updated_at=now()
                WHERE status='running' AND attempts>=3 AND lease_until<=now()
                """).update();
    }

    boolean phase(Job job, Choice choice, String phase) {
        // 丢失租约后不得再启动网络调用，也不得覆盖新领取者的进度。
        return jobSql(job, """
                UPDATE reading_assistance SET phase=:phase, provider=:provider, requested_model=:requested, updated_at=now(),
                    lease_until=now()+interval '2 minutes'
                """).param("phase", phase).param("provider", choice.provider()).param("requested", choice.model()).update() == 1;
    }

    void finish(Job job, ReadingAssistanceService.Result result, String model, ChatModel.Failure failure) {
        // 同时校验领取标识和租约，防止旧工作线程覆盖新版本。
        Integer delay = failure == null ? null : failure.retryAfterSeconds();
        jobSql(job, """
                UPDATE reading_assistance SET status=:status, claim_id=NULL, lease_until=NULL,
                    result=CAST(:result AS jsonb), provider_model=:model, error_code=:error, updated_at=now(),
                    error_http_status=:httpStatus, retry_at=now() + CAST(:delay AS integer) * interval '1 second'
                """).param("status", failure == null ? "ready" : "failed")
                .param("result", result == null ? null : json.writeValueAsString(result), java.sql.Types.VARCHAR)
                .param("model", model, java.sql.Types.VARCHAR)
                .param("error", failure == null ? null : failure.code(), java.sql.Types.VARCHAR)
                .param("httpStatus", failure == null ? null : failure.httpStatus(), java.sql.Types.INTEGER)
                .param("delay", delay, java.sql.Types.INTEGER).update();
    }

    private JdbcClient.StatementSpec jobSql(Job job, String statement) {
        return jdbc.sql(statement + " WHERE workspace_id=:space AND resource_id=:resource AND claim_id=:claim AND lease_until>now()")
                .param("space", job.workspace()).param("resource", job.resource()).param("claim", job.claim());
    }

    record Job(UUID workspace, UUID resource, String version, UUID claim, String provider, String requestedModel) {}
    record Saved(String version, String status, int attempts, ReadingAssistanceService.Result result, String model, String error,
                 String provider, String requestedModel, String phase, OffsetDateTime startedAt, OffsetDateTime updatedAt,
                 Integer httpStatus, OffsetDateTime retryAt) {}
}
