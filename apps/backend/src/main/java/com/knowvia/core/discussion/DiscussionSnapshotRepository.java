package com.knowvia.core.discussion;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import static com.knowvia.core.discussion.DiscussionSnapshots.*;

/** 快照读写同时以工作空间和资料限域，批量写入与快照元数据共用服务层事务。 */
@Repository
class DiscussionSnapshotRepository {
    private final JdbcClient jdbc;
    private final JdbcTemplate batch;

    DiscussionSnapshotRepository(JdbcClient jdbc, JdbcTemplate batch) {
        this.jdbc = jdbc;
        this.batch = batch;
    }

    Optional<Snapshot> create(UUID space, UUID resource, Import input, String hash) {
        // 相同指纹的并发插入由唯一约束裁决；失败方可在后续语句读取已提交的快照。
        return jdbc.sql("""
                INSERT INTO discussion_snapshot(workspace_id,resource_id,id,source,coverage,comment_count,content_hash)
                VALUES(:space,:resource,:id,:source,:coverage,:count,:hash)
                ON CONFLICT (workspace_id,resource_id,content_hash) DO NOTHING
                RETURNING id,source,coverage,comment_count,imported_at
                """).param("space", space).param("resource", resource).param("id", UUID.randomUUID())
                .param("source", input.source()).param("coverage", input.coverage())
                .param("count", input.comments().size()).param("hash", hash).query(this::snapshot).optional();
    }

    Optional<Snapshot> byHash(UUID space, UUID resource, String hash) {
        return jdbc.sql("""
                SELECT id,source,coverage,comment_count,imported_at FROM discussion_snapshot
                WHERE workspace_id=:space AND resource_id=:resource AND content_hash=:hash
                """).param("space", space).param("resource", resource).param("hash", hash)
                .query(this::snapshot).optional();
    }

    boolean exists(UUID space, UUID resource, UUID id) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM discussion_snapshot
                    WHERE workspace_id=:space AND resource_id=:resource AND id=:id)
                """).param("space", space).param("resource", resource).param("id", id).query(Boolean.class).single();
    }

    List<Snapshot> list(UUID space, UUID resource, UUID before, int limit) {
        return jdbc.sql("""
                SELECT s.id,s.source,s.coverage,s.comment_count,s.imported_at
                FROM discussion_snapshot s
                WHERE s.workspace_id=:space AND s.resource_id=:resource
                  AND (CAST(:before AS uuid) IS NULL OR (s.imported_at,s.id) <
                    (SELECT b.imported_at,b.id FROM discussion_snapshot b
                     WHERE b.workspace_id=:space AND b.resource_id=:resource AND b.id=:before))
                ORDER BY s.imported_at DESC,s.id DESC LIMIT :limit
                """).param("space", space).param("resource", resource).param("before", before, Types.OTHER)
                .param("limit", limit).query(this::snapshot).list();
    }

    void insertComments(UUID space, UUID resource, UUID snapshot, List<CommentInput> comments) {
        batch.batchUpdate("""
                INSERT INTO discussion_comment(workspace_id,resource_id,snapshot_id,position,source_id,parent_source_id,body,author,source_url)
                VALUES (?,?,?,?,?,?,?,?,?)
                """, IntStream.range(0, comments.size()).boxed().toList(), 250, (statement, index) -> {
            var comment = comments.get(index);
            statement.setObject(1, space);
            statement.setObject(2, resource);
            statement.setObject(3, snapshot);
            statement.setInt(4, index + 1);
            statement.setString(5, comment.id());
            statement.setString(6, comment.parentId());
            statement.setString(7, comment.text());
            statement.setString(8, comment.author());
            statement.setString(9, comment.url());
        });
    }

    List<Comment> comments(UUID space, UUID resource, UUID snapshot, int after, int limit) {
        // 快照不可变，位置游标可稳定翻页，原始文本不参与网页搜索。
        return jdbc.sql("""
                SELECT position,source_id,parent_source_id,body,author,source_url FROM discussion_comment
                WHERE workspace_id=:space AND resource_id=:resource AND snapshot_id=:id AND position>:after
                ORDER BY position LIMIT :limit
                """).param("space", space).param("resource", resource).param("id", snapshot)
                .param("after", after).param("limit", limit).query((row, index) -> new Comment(
                        row.getInt("position"), row.getString("source_id"), row.getString("parent_source_id"),
                        row.getString("body"), row.getString("author"), row.getString("source_url"))).list();
    }

    Optional<String> preparation(UUID space, UUID resource, UUID snapshot, String version) {
        return jdbc.sql("""
                SELECT report FROM discussion_preparation
                WHERE workspace_id=:space AND resource_id=:resource AND snapshot_id=:snapshot AND rules_version=:version
                """).param("space", space).param("resource", resource).param("snapshot", snapshot)
                .param("version", version).query(String.class).optional();
    }

    Optional<String> savePreparation(UUID space, UUID resource, UUID snapshot, String version, String report) {
        // 同版本的并发报告由唯一键合并。只为仍在同一资料下的快照写入。
        return jdbc.sql("""
                INSERT INTO discussion_preparation(workspace_id,resource_id,snapshot_id,rules_version,report)
                SELECT workspace_id,resource_id,id,:version,CAST(:report AS jsonb) FROM discussion_snapshot
                WHERE workspace_id=:space AND resource_id=:resource AND id=:snapshot
                ON CONFLICT DO NOTHING RETURNING report
                """).param("space", space).param("resource", resource).param("snapshot", snapshot)
                .param("version", version).param("report", report).query(String.class).optional();
    }

    private Snapshot snapshot(ResultSet row, int index) throws SQLException {
        return new Snapshot(row.getObject("id", UUID.class), row.getString("source"), row.getString("coverage"),
                row.getInt("comment_count"), row.getObject("imported_at", OffsetDateTime.class));
    }
}
