package com.knowvia.core.library;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 在当前空间直接检索已落库正文。片段以纯文本返回，由前端负责高亮。 */
@Repository
class WorkspaceSearchRepository {
    private final JdbcClient jdbc;

    WorkspaceSearchRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Hit> find(UUID space, String keyword, String type, int limit) {
        // 两类数据分别限定工作空间，网页正文按资料和空间联合关联。
        // 用字面子串匹配中文短词和技术符号，每条记录只保留排名最高的命中。
        return jdbc.sql("""
                WITH candidates AS (
                    SELECT r.id, 'resource' AS kind, r.title, w.title AS extracted_title, w.body,
                           r.created_at AS recent
                    FROM resource r
                    LEFT JOIN web_content w ON w.resource_id = r.id AND w.workspace_id = r.workspace_id
                    WHERE r.workspace_id = :space AND :type IN ('all', 'resource')
                    UNION ALL
                    SELECT n.id, 'note', n.title, NULL, n.markdown, n.updated_at
                    FROM workspace_note n
                    WHERE n.workspace_id = :space AND :type IN ('all', 'note')
                ), matches AS (
                    SELECT c.id, c.kind, c.title, c.extracted_title, c.recent, m.value, m.priority, m.pos
                    FROM candidates c
                    CROSS JOIN LATERAL (
                        SELECT fields.*, strpos(lower(fields.value), lower(:keyword)) AS pos
                        FROM (VALUES (c.title, 0), (c.extracted_title, 1), (c.body, 2)) fields(value, priority)
                        WHERE strpos(lower(fields.value), lower(:keyword)) > 0
                        ORDER BY priority
                        LIMIT 1
                    ) m
                    ORDER BY (m.priority = 2), c.recent DESC, c.kind, c.id
                    LIMIT :limit
                )
                SELECT id, kind,
                       CASE WHEN title LIKE 'http%' THEN coalesce(extracted_title, title) ELSE title END AS title,
                       CASE WHEN pos > 41 THEN '…' ELSE '' END ||
                           substring(value, greatest(1, pos - 40), least(40, pos - 1)) AS leading_text,
                       substring(value, pos, char_length(:keyword)) AS matched_text,
                       substring(value, pos + char_length(:keyword), 72) ||
                           CASE WHEN char_length(value) >= pos + char_length(:keyword) + 72
                                THEN '…' ELSE '' END AS trailing_text
                FROM matches
                ORDER BY (priority = 2), recent DESC, kind, id
                """)
                .param("space", space).param("keyword", keyword).param("type", type).param("limit", limit)
                .query((row, index) -> new Hit(row.getObject("id", UUID.class), row.getString("kind"),
                        row.getString("title"), row.getString("leading_text"), row.getString("matched_text"),
                        row.getString("trailing_text")))
                .list();
    }

    record Hit(UUID id, String kind, String title, String leading, String match, String trailing) {}
}
