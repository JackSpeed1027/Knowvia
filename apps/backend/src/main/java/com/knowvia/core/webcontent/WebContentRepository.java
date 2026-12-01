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
                SELECT CASE WHEN status='ready' AND content_kind IS NULL THEN 'needs_refresh' ELSE status END AS status,
                    title, CASE WHEN status='ready' AND content_kind='article' THEN body END AS body,
                    source_url, error_code, retryable, updated_at, content_kind, author, published_on, headings
                FROM web_content WHERE workspace_id = :space AND resource_id = :id
                """).param("space", workspace).param("id", resource)
                .query((row, i) -> new WebContentService.Content(row.getString("status"), row.getString("title"),
                        row.getString("body"), row.getString("source_url"), row.getString("error_code"),
                        row.getBoolean("retryable"), row.getObject("updated_at", OffsetDateTime.class),
                        row.getString("content_kind"), row.getString("author"), row.getObject("published_on", LocalDate.class),
                        json.readValue(row.getString("headings"), new TypeReference<List<WebContentService.Heading>>() {}))).optional();
    }

    Map<UUID,String> statuses(UUID workspace, List<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return jdbc.sql("""
                SELECT resource_id, CASE
                    WHEN status='ready' AND content_kind IS NULL THEN 'needs_refresh'
                    WHEN status='ready' AND content_kind<>'article' THEN 'metadata_ready'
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
        // 旧版正文尚未按新版规则确认，允许用户显式重新提取。排队中的重复请求不变更次数。
        jdbc.sql("""
                UPDATE web_content SET status='queued', error_code=NULL, retryable=false, updated_at=now(),
                    attempts=CASE WHEN status='ready' THEN 0 ELSE attempts END
                WHERE workspace_id=:space AND resource_id=:id
                  AND ((status='failed' AND retryable AND attempts<3) OR (status='ready' AND content_kind IS NULL))
                """).param("space", workspace).param("id", resource).update();
    }

    void expireExhaustedClaims() {
        jdbc.sql("""
                UPDATE web_content SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code='network', retryable=false, updated_at=now()
                WHERE status='fetching' AND attempts>=3 AND lease_until<=now()
                """).update();
    }

    Optional<Job> claim() {
        // 单条语句锁定并领取。工作进程中途停止时，其他进程在租约到期后可继续。
        return jdbc.sql("""
                WITH candidate AS (
                    SELECT resource_id FROM web_content
                    WHERE attempts<3 AND (status='queued' OR (status='fetching' AND lease_until<=now()))
                    ORDER BY updated_at, resource_id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                UPDATE web_content w SET status='fetching', attempts=attempts+1, claim_id=:claim,
                    lease_until=now()+interval '2 minutes', updated_at=now()
                FROM candidate c, resource r
                WHERE w.resource_id=c.resource_id AND r.id=w.resource_id AND r.workspace_id=w.workspace_id
                RETURNING w.workspace_id,w.resource_id,w.claim_id,r.normalized_url
                """).param("claim", UUID.randomUUID())
                .query((row, i) -> new Job(row.getObject("workspace_id", UUID.class), row.getObject("resource_id", UUID.class),
                        row.getObject("claim_id", UUID.class), row.getString("normalized_url"))).optional();
    }

    void ready(Job job, HtmlArticleParser.Article article, String source) {
        write(job, """
                UPDATE web_content SET status='ready', claim_id=NULL, lease_until=NULL,
                    title=:title, body=:body, source_url=:source, error_code=NULL, retryable=false, updated_at=now(),
                    content_kind=:kind, author=:author, published_on=:published, headings=CAST(:headings AS jsonb)
                """).param("title", article.title()).param("body", article.body(), java.sql.Types.VARCHAR)
                .param("source", source).param("kind", article.kind())
                .param("headings", json.writeValueAsString(article.headings()))
                .param("author", article.author(), java.sql.Types.VARCHAR)
                .param("published", article.publishedOn(), java.sql.Types.DATE).update();
    }

    void fail(Job job, String error, boolean retryable) {
        write(job, """
                UPDATE web_content SET status='failed', claim_id=NULL, lease_until=NULL,
                    error_code=:error, retryable=(:retryable AND attempts<3), updated_at=now()
                """).param("error", error).param("retryable", retryable).update();
    }

    private JdbcClient.StatementSpec write(Job job, String update) {
        // 只允许当前有效领取者提交结果，旧线程不能覆盖重领后的正文。
        return jdbc.sql(update + """
                  WHERE workspace_id=:space AND resource_id=:id AND claim_id=:claim AND lease_until>now()
                """).param("space", job.workspaceId()).param("id", job.resourceId()).param("claim", job.claimId());
    }

    record Job(UUID workspaceId, UUID resourceId, UUID claimId, String url) {}
}
