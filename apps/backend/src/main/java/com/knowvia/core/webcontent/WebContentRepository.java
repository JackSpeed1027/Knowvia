package com.knowvia.core.webcontent;

import java.time.OffsetDateTime;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/** 所有正文读写限定空间。后台领取和回写由租约与领取标识保护。 */
@Repository
class WebContentRepository {
    private static final int RETRY_COOLDOWN_SECONDS = 5;
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    WebContentRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    void enqueue(UUID workspace, UUID resource) {
        jdbc.sql("""
                INSERT INTO web_content (workspace_id, resource_id) VALUES (:space, :id)
                ON CONFLICT (resource_id) DO NOTHING
                """).param("space", workspace).param("id", resource).update();
    }

    Optional<WebContentService.Content> read(UUID workspace, UUID resource, boolean cloudEnabled) {
        return jdbc.sql("""
                SELECT CASE WHEN status='ready' AND content_kind IS NULL THEN 'needs_refresh'
                            WHEN status='ready' AND error_code IS NOT NULL AND body IS NULL THEN 'metadata_ready'
                            ELSE status END AS status,
                    title, CASE WHEN status='ready' AND content_kind IN ('article', 'video') THEN body END AS body,
                    source_url, error_code, (status='failed' OR (status='ready' AND error_code IS NOT NULL AND body IS NULL)) AS retryable,
                    updated_at, content_kind, author, published_on, headings, source_description, retry_at, video_phase,
                    (video_checkpoint->>'completed')::integer AS completed_seconds,
                    (video_checkpoint->>'total')::integer AS total_seconds,
                    video_duration_seconds, video_mode, video_cloud_usage_ms
                FROM web_content WHERE workspace_id = :space AND resource_id = :id
                """).param("space", workspace).param("id", resource)
                .query((row, i) -> new WebContentService.Content(row.getString("status"), row.getString("title"),
                        row.getString("body"), row.getString("source_url"), row.getString("error_code"),
                        row.getBoolean("retryable"), row.getObject("updated_at", OffsetDateTime.class),
                        row.getString("content_kind"), row.getString("author"), row.getObject("published_on", LocalDate.class),
                        json.readValue(row.getString("headings"), new TypeReference<List<WebContentService.Heading>>() {}),
                        row.getString("source_description"), row.getObject("retry_at", OffsetDateTime.class),
                        row.getString("video_phase"),
                        row.getObject("completed_seconds", Integer.class), row.getObject("total_seconds", Integer.class),
                        row.getObject("video_duration_seconds", Integer.class), cloudEnabled,
                        row.getString("video_mode"), row.getObject("video_cloud_usage_ms", Integer.class))).optional();
    }

    Map<UUID,String> statuses(UUID workspace, List<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return jdbc.sql("""
                SELECT resource_id, CASE
                    WHEN status='ready' AND content_kind IS NULL THEN 'needs_refresh'
                    WHEN status='ready' AND body IS NULL THEN 'metadata_ready'
                    ELSE status END AS status
                FROM web_content WHERE workspace_id = :space AND resource_id IN (:ids)
                """).param("space", workspace).param("ids", ids)
                .query((row, i) -> Map.entry(row.getObject("resource_id", UUID.class), row.getString("status")))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    Map<UUID,String> titles(UUID workspace, List<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return jdbc.sql("""
                SELECT resource_id, title FROM web_content
                WHERE workspace_id=:space AND resource_id IN (:ids) AND title IS NOT NULL AND title<>''
                """).param("space", workspace).param("ids", ids)
                .query((row, i) -> Map.entry(row.getObject("resource_id", UUID.class), row.getString("title")))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    void retry(UUID workspace, UUID resource) {
        // 用户每次显式开启一轮。冷却及排队中的请求幂等，不会增加队列或刷新冷却时间。
        jdbc.sql("""
                UPDATE web_content w SET status='queued', error_code=NULL, retryable=false, updated_at=now(),
                    attempts=0, retry_at=NULL, video_phase=NULL,
                    video_mode=CASE WHEN status='awaiting_transcription' THEN 'local' ELSE video_mode END
                WHERE workspace_id=:space AND resource_id=:id
                  AND (retry_at IS NULL OR retry_at<=now())
                  AND (status IN ('failed', 'awaiting_transcription') OR (status='ready' AND (content_kind IS NULL OR (body IS NULL AND error_code IS NOT NULL)
                      OR (content_kind<>'video' AND EXISTS (
                          SELECT 1 FROM resource r WHERE r.id=w.resource_id AND r.workspace_id=w.workspace_id
                            AND split_part(lower(r.normalized_url), '/', 3) IN
                              ('www.bilibili.com','m.bilibili.com','bilibili.com','b23.tv')
                      )))))
                """).param("space", workspace).param("id", resource).update();
    }

    void lockCloudAllowance() {
        // 部署内测共用总额度，单事务串行计算预留量，避免不同工作空间同时超额。
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(196712, 20)").query(Integer.class).single();
    }

    boolean chooseTranscription(UUID workspace, UUID resource, String mode, int allowance) {
        // 只对已有取源报价的资料开放。任务运行中，重复请求只读取原状态。
        return jdbc.sql("""
                UPDATE web_content SET status='queued', video_mode=:mode, updated_at=now(),
                    error_code=NULL, retryable=false, retry_at=NULL, attempts=0, video_phase=NULL,
                    video_cloud_reserved_seconds=CASE WHEN :mode='cloud'
                        THEN GREATEST(video_duration_seconds, video_cloud_reserved_seconds)
                        ELSE video_cloud_reserved_seconds END
                WHERE workspace_id=:space AND resource_id=:id AND video_duration_seconds IS NOT NULL
                  AND status IN ('awaiting_transcription','failed') AND (retry_at IS NULL OR retry_at<=now())
                  AND (:mode='local' OR video_duration_seconds<=video_cloud_reserved_seconds
                      OR video_duration_seconds-video_cloud_reserved_seconds <=
                      :allowance - (SELECT COALESCE(SUM(video_cloud_reserved_seconds),0) FROM web_content))
                """).param("space", workspace).param("id", resource).param("mode", mode)
                .param("allowance", allowance).update() == 1;
    }

    void expireExhaustedClaims() {
        jdbc.sql("""
                UPDATE web_content SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code='worker_interrupted', retryable=true, updated_at=now(),
                    retry_at=now()+:cooldown*interval '1 second'
                WHERE status='fetching' AND attempts>=3 AND lease_until<=now()
                """).param("cooldown", RETRY_COOLDOWN_SECONDS).update();
    }

    Optional<Job> claim(boolean video) {
        // 单条语句锁定并领取。工作进程中途停止时，其他进程在租约到期后可继续。
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT w.resource_id FROM web_content w JOIN resource r
                      ON r.id=w.resource_id AND r.workspace_id=w.workspace_id
                    WHERE w.attempts<3 AND (w.status='queued' OR (w.status='fetching' AND w.lease_until<=now()))
                      AND (split_part(lower(r.normalized_url), '/', 3) IN
                          ('www.bilibili.com','m.bilibili.com','bilibili.com','b23.tv',
                           'www.bilibili.com:443','m.bilibili.com:443','bilibili.com:443','b23.tv:443')) = :video
                    ORDER BY w.updated_at, w.resource_id LIMIT 1 FOR UPDATE OF w SKIP LOCKED
                )
                UPDATE web_content w SET status='fetching', attempts=attempts+1, claim_id=:claim,
                    lease_until=now()+interval '2 minutes',
                    video_phase=CASE WHEN :video THEN 'video_source' END, updated_at=now()
                FROM candidate c, resource r
                WHERE w.resource_id=c.resource_id AND r.id=w.resource_id AND r.workspace_id=w.workspace_id
                RETURNING w.workspace_id,w.resource_id,w.claim_id,r.normalized_url,
                    CASE WHEN w.video_mode='cloud' THEN w.video_cloud_checkpoint ELSE w.video_checkpoint END::text AS checkpoint,
                    w.video_mode,w.video_duration_seconds
                """).param("claim", UUID.randomUUID()).param("video", video)
                .query((row, i) -> new Job(row.getObject("workspace_id", UUID.class), row.getObject("resource_id", UUID.class),
                        row.getObject("claim_id", UUID.class), row.getString("normalized_url"), row.getString("checkpoint"),
                        row.getString("video_mode"), row.getObject("video_duration_seconds", Integer.class))).optional();
    }

    void ready(Job job, HtmlArticleParser.Article article, String source) {
        ready(job, article, source, null, null);
    }

    boolean ready(Job job, HtmlArticleParser.Article article, String source, String videoPhase, Integer usageMs) {
        return write(job, """
                UPDATE web_content SET status='ready', claim_id=NULL, lease_until=NULL,
                    title=COALESCE(:title,title), body=:body, source_url=:source, error_code=:issue,
                    retryable=CAST(:issue AS text) IS NOT NULL, updated_at=now(),
                    source_description=COALESCE(:description,source_description),
                    retry_at=CASE WHEN CAST(:issue AS text) IS NOT NULL THEN now()+:cooldown*interval '1 second' END,
                    content_kind=:kind, author=:author, published_on=:published, headings=CAST(:headings AS jsonb),
                    video_phase=:videoPhase, video_checkpoint=NULL, video_cloud_checkpoint=NULL,
                    video_cloud_usage_ms=COALESCE(:usage,video_cloud_usage_ms),
                    video_cloud_reserved_seconds=CASE WHEN :videoPhase='video_subtitle' AND video_cloud_usage_ms IS NULL
                        THEN 0 ELSE video_cloud_reserved_seconds END
                """).param("title", article.title(), java.sql.Types.VARCHAR).param("body", article.body(), java.sql.Types.VARCHAR)
                .param("source", source).param("kind", article.kind())
                .param("description", article.description(), java.sql.Types.VARCHAR)
                .param("issue", article.partialReason(), java.sql.Types.VARCHAR).param("cooldown", RETRY_COOLDOWN_SECONDS)
                .param("headings", json.writeValueAsString(article.headings()))
                .param("author", article.author(), java.sql.Types.VARCHAR)
                .param("published", article.publishedOn(), java.sql.Types.DATE)
                .param("videoPhase", videoPhase, java.sql.Types.VARCHAR)
                .param("usage", usageMs, java.sql.Types.INTEGER).update() == 1;
    }

    void awaitTranscription(Job job, VideoTranscriptExtractor.Result result) {
        // 已确认无可用字幕，只保留元信息与报价；选择之前不会下载或上传音轨。
        write(job, """
                UPDATE web_content SET status='awaiting_transcription', claim_id=NULL, lease_until=NULL,
                    title=:title, author=:author, source_description=:description, source_url=:source,
                    content_kind='video', video_duration_seconds=:duration, video_phase=NULL, updated_at=now()
                """).param("title", result.title(), java.sql.Types.VARCHAR)
                .param("author", result.author(), java.sql.Types.VARCHAR)
                .param("description", result.description(), java.sql.Types.VARCHAR)
                .param("source", result.sourceUrl()).param("duration", result.duration()).update();
    }

    boolean videoProgress(Job job, VideoTranscriptExtractor.Progress progress) {
        // 续租和保存检查点共用领取标识；心跳不改变阶段更新时间或覆盖既有转录片段。
        return write(job, """
                UPDATE web_content SET lease_until=now()+interval '2 minutes',
                    updated_at=CASE WHEN COALESCE(:phase,video_phase) IS DISTINCT FROM video_phase THEN now() ELSE updated_at END,
                    video_phase=COALESCE(:phase,video_phase),
                    video_checkpoint=CASE WHEN video_mode='cloud' THEN video_checkpoint
                        ELSE COALESCE(CAST(:checkpoint AS jsonb),video_checkpoint) END,
                    video_cloud_checkpoint=CASE WHEN video_mode='cloud'
                        THEN COALESCE(CAST(:checkpoint AS jsonb),video_cloud_checkpoint) ELSE video_cloud_checkpoint END
                """).param("phase", progress.phase(), java.sql.Types.VARCHAR)
                .param("checkpoint", progress.checkpoint(), java.sql.Types.VARCHAR).update() == 1;
    }

    void fail(Job job, String error) {
        write(job, """
                UPDATE web_content SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code=:error, retryable=true, updated_at=now(), retry_at=now()+:cooldown*interval '1 second'
                """).param("error", error).param("cooldown", RETRY_COOLDOWN_SECONDS).update();
    }

    private JdbcClient.StatementSpec write(Job job, String update) {
        // 只允许当前有效领取者提交结果，旧线程不能覆盖重领后的正文。
        return jdbc.sql(update + """
                  WHERE workspace_id=:space AND resource_id=:id AND claim_id=:claim AND lease_until>now()
                """).param("space", job.workspaceId()).param("id", job.resourceId()).param("claim", job.claimId());
    }

    record Job(UUID workspaceId, UUID resourceId, UUID claimId, String url, String checkpoint, String mode,
               Integer duration) {}
}
