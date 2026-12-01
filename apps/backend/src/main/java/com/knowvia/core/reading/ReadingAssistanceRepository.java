package com.knowvia.core.reading;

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
                SELECT body_version, status, attempts, result, provider_model, error_code
                FROM reading_assistance WHERE workspace_id=:space AND resource_id=:resource
                """).param("space", workspace).param("resource", resource)
                .query((row, index) -> {
                    String result = row.getString("result");
                    return new Saved(row.getString("body_version"), row.getString("status"), row.getInt("attempts"),
                            result == null ? null : json.readValue(result, ReadingAssistanceService.Result.class),
                            row.getString("provider_model"), row.getString("error_code"));
                }).optional();
    }

    void enqueue(UUID workspace, UUID resource, String version, OffsetDateTime extractedAt) {
        // 只用用户刚读到的提取版本入队。重复点击复用同版排队、运行和已完成的任务。
        jdbc.sql("""
                INSERT INTO reading_assistance (workspace_id, resource_id, body_version, status)
                SELECT workspace_id, resource_id, :version, 'queued' FROM web_content
                WHERE workspace_id=:space AND resource_id=:resource AND updated_at=:extractedAt AND status='ready'
                ON CONFLICT (resource_id) DO UPDATE SET
                    body_version=excluded.body_version, status='queued',
                    attempts=CASE WHEN reading_assistance.body_version=excluded.body_version
                                  AND reading_assistance.error_code IS DISTINCT FROM 'invalid_output'
                                  THEN reading_assistance.attempts ELSE 0 END,
                    claim_id=NULL, lease_until=NULL, result=NULL, provider_model=NULL, error_code=NULL, updated_at=now()
                WHERE reading_assistance.workspace_id=excluded.workspace_id AND
                    (reading_assistance.body_version<>excluded.body_version OR
                     (reading_assistance.status='failed' AND
                      (reading_assistance.attempts<3 OR reading_assistance.error_code='invalid_output')))
                """).param("space", workspace).param("resource", resource)
                .param("version", version).param("extractedAt", extractedAt).update();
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
                    lease_until=now()+interval '2 minutes', updated_at=now()
                FROM candidate c WHERE a.resource_id=c.resource_id
                RETURNING a.workspace_id, a.resource_id, a.body_version, a.claim_id
                """).param("claim", UUID.randomUUID())
                .query((row, index) -> new Job(row.getObject("workspace_id", UUID.class),
                        row.getObject("resource_id", UUID.class), row.getString("body_version"),
                        row.getObject("claim_id", UUID.class))).optional();
    }

    void expireExhaustedClaims() {
        jdbc.sql("""
                UPDATE reading_assistance SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code='worker_interrupted', updated_at=now()
                WHERE status='running' AND attempts>=3 AND lease_until<=now()
                """).update();
    }

    void finish(Job job, ReadingAssistanceService.Result result, String model, String error) {
        // 同时校验领取标识和租约，防止旧工作线程覆盖新版本。
        jdbc.sql("""
                UPDATE reading_assistance SET status=:status, claim_id=NULL, lease_until=NULL,
                    result=CAST(:result AS jsonb), provider_model=:model, error_code=:error, updated_at=now()
                WHERE workspace_id=:space AND resource_id=:resource AND claim_id=:claim AND lease_until>now()
                """).param("status", error == null ? "ready" : "failed")
                .param("result", result == null ? null : json.writeValueAsString(result), java.sql.Types.VARCHAR)
                .param("model", model, java.sql.Types.VARCHAR).param("error", error, java.sql.Types.VARCHAR)
                .param("space", job.workspace()).param("resource", job.resource()).param("claim", job.claim()).update();
    }

    record Job(UUID workspace, UUID resource, String version, UUID claim) {}
    record Saved(String version, String status, int attempts, ReadingAssistanceService.Result result, String model, String error) {}
}
