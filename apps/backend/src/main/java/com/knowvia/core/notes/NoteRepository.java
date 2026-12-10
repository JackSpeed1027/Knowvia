package com.knowvia.core.notes;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import static com.knowvia.core.notes.WorkspaceNotes.*;

/** 按空间限定笔记、版本和摘录。版本写入和首次摘录由服务层事务统一提交。 */
@Repository
class NoteRepository {
    private final JdbcClient jdbc;

    NoteRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Summary> list(UUID space) {
        return jdbc.sql("""
                SELECT id,title,version,updated_at FROM workspace_note
                WHERE workspace_id=:space ORDER BY updated_at DESC,id DESC
                """).param("space", space).query(this::summary).list();
    }

    List<Summary> listInFolder(UUID space, UUID folder) {
        // 专题列表与全局列表共用笔记主键，按空间与专题过滤。
        return jdbc.sql("""
                SELECT id,title,version,updated_at FROM workspace_note
                WHERE workspace_id=:space AND folder_id=:folder ORDER BY updated_at DESC,id DESC
                """).param("space", space).param("folder", folder).query(this::summary).list();
    }

    String sourceUrl(UUID space, UUID resource) {
        return jdbc.sql("SELECT url FROM resource WHERE workspace_id=:space AND id=:resource")
                .param("space", space).param("resource", resource).query(String.class).optional().orElse("");
    }

    Optional<Note> find(UUID space, UUID id) {
        return jdbc.sql("SELECT * FROM workspace_note WHERE workspace_id=:space AND id=:id")
                .param("space", space).param("id", id).query(this::note).optional();
    }

    Optional<Note> create(UUID space, UUID id, String title, String markdown) {
        return create(space, null, id, title, markdown);
    }

    Optional<Note> create(UUID space, UUID folder, UUID id, String title, String markdown) {
        return jdbc.sql("""
                INSERT INTO workspace_note(workspace_id,folder_id,id,title,markdown) VALUES (:space,:folder,:id,:title,:markdown)
                ON CONFLICT DO NOTHING RETURNING *
                """).param("space", space).param("folder", folder, java.sql.Types.OTHER)
                .param("id", id).param("title", title).param("markdown", markdown)
                .query(this::note).optional();
    }

    Optional<Note> save(UUID space, UUID id, Edit edit) {
        // 只有匹配基础版本且内容有变化才写入，过期编辑无法覆盖更新的正文。
        return jdbc.sql("""
                UPDATE workspace_note SET title=:title,markdown=:markdown,version=version+1,updated_at=now()
                WHERE workspace_id=:space AND id=:id AND version=:version
                    AND (title,markdown) IS DISTINCT FROM (:title,:markdown)
                RETURNING *
                """).param("space", space).param("id", id).param("version", edit.version())
                .param("title", edit.title()).param("markdown", edit.markdown()).query(this::note).optional();
    }

    void snapshot(UUID space, Note note) {
        jdbc.sql("""
                INSERT INTO workspace_note_version(workspace_id,note_id,version,title,markdown)
                VALUES (:space,:id,:version,:title,:markdown)
                """).param("space", space).param("id", note.id()).param("version", note.version())
                .param("title", note.title()).param("markdown", note.markdown()).update();
    }

    List<VersionSummary> versions(UUID space, UUID id, long before) {
        return jdbc.sql("""
                SELECT version,saved_at FROM workspace_note_version
                WHERE workspace_id=:space AND note_id=:id AND version<:before ORDER BY version DESC LIMIT 50
                """).param("space", space).param("id", id).param("before", before)
                .query((row, i) -> new VersionSummary(row.getLong("version"), row.getObject("saved_at", OffsetDateTime.class))).list();
    }

    Optional<Snapshot> version(UUID space, UUID id, long version) {
        return jdbc.sql("""
                SELECT title,markdown FROM workspace_note_version
                WHERE workspace_id=:space AND note_id=:id AND version=:version
                """).param("space", space).param("id", id).param("version", version)
                .query((row, i) -> new Snapshot(row.getString("title"), row.getString("markdown"))).optional();
    }

    List<Excerpt> excerpts(UUID space, UUID id) {
        return jdbc.sql("""
                SELECT e.*, COALESCE(w.status='ready' AND w.content_kind IN ('article', 'video') AND
                    encode(sha256(convert_to(w.body,'UTF8')),'hex')=e.body_version,false) AS current_source
                FROM workspace_note_excerpt e LEFT JOIN web_content w
                    ON (w.workspace_id,w.resource_id)=(e.workspace_id,e.resource_id)
                WHERE e.workspace_id=:space AND e.note_id=:id ORDER BY e.captured_at,e.id
                """).param("space", space).param("id", id).query((row, i) -> new Excerpt(
                        row.getObject("resource_id", UUID.class), row.getObject("id", UUID.class), row.getString("body_version"),
                        row.getInt("paragraph"), row.getString("quote"), row.getString("source_title"), row.getString("source_url"),
                        row.getBoolean("current_source"))).list();
    }

    Optional<UUID> capturedNote(UUID space, UUID id, UUID resource) {
        return jdbc.sql("""
                SELECT note_id FROM workspace_note_excerpt WHERE workspace_id=:space AND id=:id AND resource_id=:resource
                """).param("space", space).param("id", id).param("resource", resource).query(UUID.class).optional();
    }

    boolean append(UUID space, UUID note, Excerpt excerpt) {
        // 摘录事务从不写正文，追加与另一标签页的正文保存可以安全并发。
        int inserted = jdbc.sql("""
                INSERT INTO workspace_note_excerpt(workspace_id,id,note_id,resource_id,body_version,paragraph,quote,source_title,source_url)
                VALUES (:space,:id,:note,:resource,:version,:paragraph,:quote,:title,:url)
                ON CONFLICT DO NOTHING
                """).param("space", space).param("id", excerpt.id()).param("note", note)
                .param("resource", excerpt.resourceId()).param("version", excerpt.bodyVersion())
                .param("paragraph", excerpt.paragraph()).param("quote", excerpt.quote())
                .param("title", excerpt.sourceTitle()).param("url", excerpt.sourceUrl()).update();
        if (inserted == 0) return false;
        jdbc.sql("UPDATE workspace_note SET updated_at=GREATEST(updated_at,now()) WHERE workspace_id=:space AND id=:id")
                .param("space", space).param("id", note).update();
        return true;
    }

    private Note note(ResultSet row, int index) throws SQLException {
        return new Note(row.getObject("id", UUID.class), row.getString("title"), row.getString("markdown"),
                row.getLong("version"), row.getObject("updated_at", OffsetDateTime.class), row.getObject("folder_id", UUID.class));
    }

    private Summary summary(ResultSet row, int index) throws SQLException {
        return new Summary(row.getObject("id", UUID.class), row.getString("title"),
                row.getLong("version"), row.getObject("updated_at", OffsetDateTime.class));
    }
}
