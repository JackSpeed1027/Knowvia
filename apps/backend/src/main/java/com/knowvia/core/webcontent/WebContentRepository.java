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

    Optional<WebContentService.Content> read(UUID workspace, UUID resource) {
        return jdbc.sql("""
                SELECT CASE WHEN status='ready' AND content_kind IS NULL THEN 'needs_refresh'
                            WHEN status='ready' AND error_code IS NOT NULL AND body IS NULL THEN 'metadata_ready'
                            ELSE status END AS status,
                    title, CASE WHEN status='ready' AND content_kind IN ('article', 'video') THEN body END AS body,
                    source_url, error_code, (status='failed' OR (status='ready' AND error_code IS NOT NULL AND body IS NULL)) AS retryable,
                    updated_at, content_kind, author, published_on, headings, source_description, retry_at, video_phase,
                    (video_checkpoint->>'completed')::integer AS completed_seconds,
                    (video_checkpoint->>'total')::integer AS total_seconds
                FROM web_content WHERE workspace_id = :space AND resource_id = :id
                """).param("space", workspace).param("id", resource)
                .query((row, i) -> new WebContentService.Content(row.getString("status"), row.getString("title"),
                        row.getString("body"), row.getString("source_url"), row.getString("error_code"),
                        row.getBoolean("retryable"), row.getObject("updated_at", OffsetDateTime.class),
                        row.getString("content_kind"), row.getString("author"), row.getObject("published_on", LocalDate.class),
                        json.readValue(row.getString("headings"), new TypeReference<List<WebContentService.Heading>>() {}),
                        row.getString("source_description"), row.getObject("retry_at", OffsetDateTime.class),
                        row.getString("video_phase"),
                        row.getObject("completed_seconds", Integer.class), row.getObject("total_seconds", Integer.class))).optional();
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
                    attempts=0, retry_at=NULL, video_phase=NULL
                WHERE workspace_id=:space AND resource_id=:id
                  AND (retry_at IS NULL OR retry_at<=now())
                  AND (status='failed' OR (status='ready' AND (content_kind IS NULL OR (body IS NULL AND error_code IS NOT NULL)
                      OR (content_kind<>'video' AND EXISTS (
                          SELECT 1 FROM resource r WHERE r.id=w.resource_id AND r.workspace_id=w.workspace_id
                            AND split_part(lower(r.normalized_url), '/', 3) IN
                              ('www.bilibili.com','m.bilibili.com','bilibili.com','b23.tv')
                      )))))
                """).param("space", workspace).param("id", resource).update();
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
                RETURNING w.workspace_id,w.resource_id,w.claim_id,r.normalized_url,w.video_checkpoint::text AS checkpoint
                """).param("claim", UUID.randomUUID()).param("video", video)
                .query((row, i) -> new Job(row.getObject("workspace_id", UUID.class), row.getObject("resource_id", UUID.class),
                        row.getObject("claim_id", UUID.class), row.getString("normalized_url"), row.getString("checkpoint"))).optional();
    }

    void ready(Job job, HtmlArticleParser.Article article, String source) {
        ready(job, article, source, null);
    }

    boolean ready(Job job, HtmlArticleParser.Article article, String source, String videoPhase) {
        return write(job, """
                UPDATE web_content SET status='ready', claim_id=NULL, lease_until=NULL,
                    title=COALESCE(:title,title), body=:body, source_url=:source, error_code=:issue,
                    retryable=CAST(:issue AS text) IS NOT NULL, updated_at=now(),
                    source_description=COALESCE(:description,source_description),
                    retry_at=CASE WHEN CAST(:issue AS text) IS NOT NULL THEN now()+:cooldown*interval '1 second' END,
                    content_kind=:kind, author=:author, published_on=:published, headings=CAST(:headings AS jsonb),
                    video_phase=:videoPhase, video_checkpoint=NULL
                """).param("title", article.title(), java.sql.Types.VARCHAR).param("body", article.body(), java.sql.Types.VARCHAR)
                .param("source", source).param("kind", article.kind())
                .param("description", article.description(), java.sql.Types.VARCHAR)
                .param("issue", article.partialReason(), java.sql.Types.VARCHAR).param("cooldown", RETRY_COOLDOWN_SECONDS)
                .param("headings", json.writeValueAsString(article.headings()))
                .param("author", article.author(), java.sql.Types.VARCHAR)
                .param("published", article.publishedOn(), java.sql.Types.DATE)
                .param("videoPhase", videoPhase, java.sql.Types.VARCHAR).update() == 1;
    }

    boolean videoProgress(Job job, VideoTranscriptExtractor.Progress progress) {
        // 续租和保存检查点共用领取标识；心跳不改变阶段更新时间或覆盖既有转录片段。
        return write(job, """
                UPDATE web_content SET lease_until=now()+interval '2 minutes',
                    updated_at=CASE WHEN COALESCE(:phase,video_phase) IS DISTINCT FROM video_phase THEN now() ELSE updated_at END,
                    video_phase=COALESCE(:phase,video_phase),
                    video_checkpoint=COALESCE(CAST(:checkpoint AS jsonb),video_checkpoint)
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

    record Job(UUID workspaceId, UUID resourceId, UUID claimId, String url, String checkpoint) {}
}
