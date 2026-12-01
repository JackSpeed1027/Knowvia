package com.knowvia.core.library;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import static com.knowvia.core.library.LibraryModels.*;

/** PostgreSQL 查询与写入。实体和关系查询始终带工作空间条件。 */
@Repository
class LibraryRepository {
    private final JdbcClient jdbc;

    LibraryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    boolean ownsWorkspace(UUID workspaceId, String normalizedEmail) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM workspace w JOIN app_user u ON u.id = w.owner_user_id
                    WHERE w.id = :workspace AND u.normalized_email = :email AND u.verified_at IS NOT NULL
                )
                """)
                .param("workspace", workspaceId)
                .param("email", normalizedEmail)
                .query(Boolean.class).single();
    }

    List<Folder> folders(UUID workspaceId) {
        return jdbc.sql("""
                SELECT id, parent_id, name FROM folder WHERE workspace_id = :workspace ORDER BY name, id
                """)
                .param("workspace", workspaceId)
                .query((row, index) -> new Folder(row.getObject("id", UUID.class),
                        row.getObject("parent_id", UUID.class), row.getString("name")))
                .list();
    }

    boolean insertFolder(UUID workspaceId, Folder folder) {
        return jdbc.sql("""
                INSERT INTO folder (id, workspace_id, parent_id, name)
                VALUES (:id, :workspace, :parent, :name)
                ON CONFLICT (workspace_id, parent_id, name) DO NOTHING
                """)
                .param("id", folder.id()).param("workspace", workspaceId)
                .param("parent", folder.parentId(), java.sql.Types.OTHER)
                .param("name", folder.name()).update() == 1;
    }

    List<Tag> tags(UUID workspaceId) {
        return jdbc.sql("SELECT id, name FROM tag WHERE workspace_id = :workspace ORDER BY name, id")
                .param("workspace", workspaceId)
                .query((row, index) -> new Tag(row.getObject("id", UUID.class), row.getString("name")))
                .list();
    }

    boolean insertTag(UUID workspaceId, Tag tag, String normalizedName) {
        return jdbc.sql("""
                INSERT INTO tag (id, workspace_id, name, normalized_name)
                VALUES (:id, :workspace, :name, :normalized)
                ON CONFLICT (workspace_id, normalized_name) DO NOTHING
                """)
                .param("id", tag.id()).param("workspace", workspaceId)
                .param("name", tag.name()).param("normalized", normalizedName).update() == 1;
    }

    boolean ownsFolders(UUID workspaceId, List<UUID> folderIds) {
        if (folderIds.isEmpty()) return true;
        return jdbc.sql("SELECT count(*) FROM folder WHERE workspace_id = :workspace AND id IN (:ids)")
                .param("workspace", workspaceId).param("ids", folderIds)
                .query(Long.class).single() == folderIds.size();
    }

    boolean ownsTags(UUID workspaceId, List<UUID> tagIds) {
        if (tagIds.isEmpty()) return true;
        return jdbc.sql("SELECT count(*) FROM tag WHERE workspace_id = :workspace AND id IN (:ids)")
                .param("workspace", workspaceId).param("ids", tagIds)
                .query(Long.class).single() == tagIds.size();
    }

    Optional<Resource> insertResource(UUID workspaceId, String url, String normalizedUrl, String hash, String title) {
        return jdbc.sql("""
                INSERT INTO resource (id, workspace_id, url, normalized_url, url_hash, title)
                VALUES (:id, :workspace, :url, :normalized, :hash, :title)
                ON CONFLICT (workspace_id, url_hash) DO NOTHING
                RETURNING id, url, title, organization_status, version
                """)
                .param("id", UUID.randomUUID()).param("workspace", workspaceId)
                .param("url", url).param("normalized", normalizedUrl)
                .param("hash", hash).param("title", title)
                .query(LibraryRepository::resourceRow).optional();
    }

    ExistingResource findByHash(UUID workspaceId, String hash) {
        return jdbc.sql("""
                SELECT id, url, normalized_url, title, organization_status, version FROM resource
                WHERE workspace_id = :workspace AND url_hash = :hash
                """)
                .param("workspace", workspaceId).param("hash", hash)
                .query((row, index) -> new ExistingResource(resourceRow(row, index), row.getString("normalized_url")))
                .single();
    }

    Optional<Resource> findResource(UUID workspaceId, UUID resourceId) {
        return jdbc.sql("""
                SELECT id, url, title, organization_status, version FROM resource
                WHERE workspace_id = :workspace AND id = :id
                """)
                .param("workspace", workspaceId).param("id", resourceId)
                .query(LibraryRepository::resourceRow).optional();
    }

    List<Resource> listResources(UUID workspaceId, boolean inboxOnly, UUID folderId, UUID tagId, UUID cursor, int limit) {
        // 游标通过同空间资料定位，同一时间戳下用 ID 保证稳定顺序。
        return jdbc.sql("""
                SELECT id, url, title, organization_status, version
                FROM resource
                WHERE workspace_id = :workspace
                  AND (NOT :inbox OR organization_status = 'pending')
                  AND (CAST(:folder AS uuid) IS NULL OR EXISTS (
                      SELECT 1 FROM resource_folder f WHERE f.workspace_id = resource.workspace_id
                          AND f.resource_id = resource.id AND f.folder_id = :folder
                  ))
                  AND (CAST(:tag AS uuid) IS NULL OR EXISTS (
                      SELECT 1 FROM resource_tag t WHERE t.workspace_id = resource.workspace_id
                          AND t.resource_id = resource.id AND t.tag_id = :tag
                  ))
                  AND (CAST(:cursor AS uuid) IS NULL OR (created_at, id) < (
                      SELECT created_at, id FROM resource WHERE workspace_id = :workspace AND id = :cursor
                  ))
                ORDER BY created_at DESC, id DESC
                LIMIT :limit
                """)
                .param("workspace", workspaceId).param("inbox", inboxOnly)
                .param("folder", folderId, java.sql.Types.OTHER)
                .param("tag", tagId, java.sql.Types.OTHER)
                .param("cursor", cursor, java.sql.Types.OTHER).param("limit", limit)
                .query(LibraryRepository::resourceRow).list();
    }

    long inboxCount(UUID workspaceId) {
        return jdbc.sql("SELECT count(*) FROM resource WHERE workspace_id = :workspace AND organization_status = 'pending'")
                .param("workspace", workspaceId).query(Long.class).single();
    }

    List<Resource> lockResources(UUID workspaceId, List<UUID> ids) {
        // 批量请求按资料主键取得行锁，重叠选择不会按两种顺序互锁。
        return jdbc.sql("""
                SELECT id, url, title, organization_status, version FROM resource
                WHERE workspace_id = :workspace AND id IN (:ids)
                ORDER BY id FOR UPDATE
                """)
                .param("workspace", workspaceId).param("ids", ids)
                .query(LibraryRepository::resourceRow).list();
    }

    Resource changeOrganizationStatus(UUID workspaceId, UUID resourceId, String status) {
        // 状态变更使用同一资料版本号，让过期分类编辑能识别冲突。
        return jdbc.sql("""
                UPDATE resource SET organization_status = :status, version = version + 1
                WHERE workspace_id = :workspace AND id = :id
                RETURNING id, url, title, organization_status, version
                """)
                .param("workspace", workspaceId).param("id", resourceId).param("status", status)
                .query(LibraryRepository::resourceRow).single();
    }

    Optional<Resource> lockResource(UUID workspaceId, UUID resourceId) {
        return jdbc.sql("""
                SELECT id, url, title, organization_status, version FROM resource
                WHERE workspace_id = :workspace AND id = :id FOR UPDATE
                """)
                .param("workspace", workspaceId).param("id", resourceId)
                .query(LibraryRepository::resourceRow).optional();
    }

    // 替换方法都在服务事务和资料行锁内调用，删除旧关系与插入新关系一起提交。
    void replaceFolders(UUID workspaceId, UUID resourceId, List<UUID> folderIds) {
        jdbc.sql("DELETE FROM resource_folder WHERE workspace_id = :workspace AND resource_id = :resource")
                .param("workspace", workspaceId).param("resource", resourceId).update();
        for (UUID folderId : folderIds) {
            jdbc.sql("""
                    INSERT INTO resource_folder (workspace_id, resource_id, folder_id) VALUES (:workspace, :resource, :folder)
                    """)
                    .param("workspace", workspaceId).param("resource", resourceId).param("folder", folderId).update();
        }
    }

    void replaceTags(UUID workspaceId, UUID resourceId, List<UUID> tagIds) {
        jdbc.sql("DELETE FROM resource_tag WHERE workspace_id = :workspace AND resource_id = :resource")
                .param("workspace", workspaceId).param("resource", resourceId).update();
        for (UUID tagId : tagIds) {
            jdbc.sql("""
                    INSERT INTO resource_tag (workspace_id, resource_id, tag_id) VALUES (:workspace, :resource, :tag)
                    """)
                    .param("workspace", workspaceId).param("resource", resourceId).param("tag", tagId).update();
        }
    }

    Resource advanceVersion(UUID workspaceId, UUID resourceId) {
        return jdbc.sql("""
                UPDATE resource SET version = version + 1 WHERE workspace_id = :workspace AND id = :id
                RETURNING id, url, title, organization_status, version
                """)
                .param("workspace", workspaceId).param("id", resourceId)
                .query(LibraryRepository::resourceRow).single();
    }

    Classification classification(UUID workspaceId, Resource resource) {
        var folderIds = jdbc.sql("""
                SELECT folder_id FROM resource_folder WHERE workspace_id = :workspace AND resource_id = :id ORDER BY folder_id
                """)
                .param("workspace", workspaceId).param("id", resource.id()).query(UUID.class).list();
        var tagIds = jdbc.sql("""
                SELECT tag_id FROM resource_tag WHERE workspace_id = :workspace AND resource_id = :id ORDER BY tag_id
                """)
                .param("workspace", workspaceId).param("id", resource.id()).query(UUID.class).list();
        return new Classification(resource, folderIds, tagIds);
    }

    private static Resource resourceRow(ResultSet row, int index) throws SQLException {
        return new Resource(row.getObject("id", UUID.class), row.getString("url"), row.getString("title"),
                row.getString("organization_status"), row.getLong("version"));
    }

    record ExistingResource(Resource resource, String normalizedUrl) {}
}
