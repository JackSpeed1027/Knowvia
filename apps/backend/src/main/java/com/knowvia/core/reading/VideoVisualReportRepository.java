package com.knowvia.core.reading;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 报告和图像都以空间、资料、转录版本限定。数据库不保存原始视频。 */
@Repository
class VideoVisualReportRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    VideoVisualReportRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    void enqueue(UUID space, UUID resource, String version, String source, java.time.OffsetDateTime extractedAt,
                 String model, List<VideoVisualReports.Candidate> candidates) {
        // 只接受当前正文；任务排队、运行或就绪时复用，不重复抽帧或发送图片。
        jdbc.sql("""
                INSERT INTO video_visual_report (workspace_id,resource_id,body_version,source_url,vision_model,candidates)
                SELECT workspace_id,resource_id,:version,:source,:model,CAST(:candidates AS jsonb)
                FROM web_content WHERE workspace_id=:space AND resource_id=:id AND updated_at=:extractedAt AND status='ready'
                ON CONFLICT (workspace_id,resource_id,body_version) DO UPDATE SET status='queued',attempts=0,
                    claim_id=NULL,lease_until=NULL,error_code=NULL,updated_at=now(),source_url=excluded.source_url,
                    vision_model=excluded.vision_model,candidates=excluded.candidates
                WHERE video_visual_report.status='failed' AND video_visual_report.updated_at<=now()-interval '5 seconds'
                """).param("space", space).param("id", resource).param("version", version).param("source", source)
                .param("extractedAt", extractedAt).param("model", model, java.sql.Types.VARCHAR)
                .param("candidates", json.writeValueAsString(candidates)).update();
    }

    Optional<Saved> read(UUID space, UUID resource, String version) {
        // 查询报告概要时移除图像字段。浏览器按需单独读取具有访问控制的 JPEG。
        return jdbc.sql("""
                SELECT status,source_url,error_code,updated_at,
                    (SELECT jsonb_agg(frame - 'jpeg' ORDER BY position)
                     FROM jsonb_array_elements(frames) WITH ORDINALITY AS entries(frame,position)) AS metadata
                FROM video_visual_report WHERE workspace_id=:space AND resource_id=:id AND body_version=:version
                """).param("space", space).param("id", resource).param("version", version)
                .query((row, i) -> new Saved(row.getString("status"), row.getString("source_url"), row.getString("error_code"),
                        row.getObject("updated_at", java.time.OffsetDateTime.class),
                        row.getString("metadata") == null ? null : json.readTree(row.getString("metadata")))).optional();
    }

    Optional<String> image(UUID space, UUID resource, String version, int index) {
        return jdbc.sql("""
                SELECT (frames -> :idx) ->> 'jpeg' AS jpeg FROM video_visual_report
                WHERE workspace_id=:space AND resource_id=:id AND body_version=:version AND status='ready'
                    AND jsonb_array_length(frames)>:idx
                """).param("idx", index).param("space", space).param("id", resource).param("version", version)
                .query(String.class).optional();
    }

    Optional<Job> claim() {
        // 单条 SQL 原子领取并跳过其他进程持有的行，失败超过上限由下一次轮询结束。
        jdbc.sql("""
                UPDATE video_visual_report SET status='failed',claim_id=NULL,lease_until=NULL,
                    error_code='visual_capture_failed',updated_at=now()
                WHERE status='running' AND attempts>=2 AND lease_until<=now()
                """).update();
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT workspace_id,resource_id,body_version FROM video_visual_report
                    WHERE attempts<2 AND (status='queued' OR (status='running' AND lease_until<=now()))
                    ORDER BY updated_at,resource_id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                UPDATE video_visual_report r SET status='running',attempts=attempts+1,claim_id=:claim,
                    lease_until=now()+interval '6 minutes',updated_at=now()
                FROM candidate c WHERE (r.workspace_id,r.resource_id,r.body_version)=(c.workspace_id,c.resource_id,c.body_version)
                RETURNING r.workspace_id,r.resource_id,r.body_version,r.claim_id,r.source_url,r.vision_model,r.candidates,r.attempts
                """).param("claim", UUID.randomUUID()).query((row, i) -> new Job(row.getObject("workspace_id", UUID.class),
                row.getObject("resource_id", UUID.class), row.getString("body_version"), row.getObject("claim_id", UUID.class),
                row.getString("source_url"), row.getString("vision_model"),
                json.readValue(row.getString("candidates"), new TypeReference<List<VideoVisualReports.Candidate>>() {}),
                row.getInt("attempts"))).optional();
    }

    void finish(Job job, List<VideoFrameCapture.Frame> frames, String error) {
        // 当前租约失效或被接管时，旧进程不能覆盖已发布截图及笔记引用。
        jdbc.sql("""
                UPDATE video_visual_report SET status=:status,frames=CAST(:frames AS jsonb),error_code=:error,
                    claim_id=NULL,lease_until=NULL,updated_at=now()
                WHERE workspace_id=:space AND resource_id=:id AND body_version=:version AND claim_id=:claim AND lease_until>now()
                """).param("status", frames.isEmpty() ? "failed" : "ready")
                .param("frames", json.writeValueAsString(frames)).param("error", error, java.sql.Types.VARCHAR)
                .param("space", job.space()).param("id", job.resource()).param("version", job.version())
                .param("claim", job.claim()).update();
    }

    record Saved(String status, String source, String error, java.time.OffsetDateTime updatedAt, JsonNode frames) {}
    record Job(UUID space, UUID resource, String version, UUID claim, String source, String model,
               List<VideoVisualReports.Candidate> candidates, int attempt) {}
}
