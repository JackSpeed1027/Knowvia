package com.knowvia.core.library;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** 资料库接口契约。列表游标和资源版本均由服务端返回。 */
final class LibraryModels {
    private LibraryModels() {}

    record Folder(UUID id, UUID parentId, String name) {}
    record Tag(UUID id, String name) {}
    record Resource(UUID id, String url, String title, String organizationStatus, long version) {}
    record SavedResource(Resource resource, boolean reused) {}
    record Classification(Resource resource, List<UUID> folderIds, List<UUID> tagIds) {}
    record NewFolder(String name, UUID parentId) {}
    record NewTag(String name) {}
    record Bookmark(String url, String title) {}
    record ClassificationEdit(Long version, List<UUID> folderIds, List<UUID> tagIds) {}
    record ResourcePage(List<Resource> items, UUID nextCursor, long inboxCount, Map<UUID, String> contentStatuses,
                        Map<UUID, String> contentTitles) {}
    record CompleteOrganization(UUID destinationFolderId) {}
    record BatchOrganization(List<UUID> resourceIds, UUID destinationFolderId) {}
    record OrganizationResult(Classification item, int changedCount, long inboxCount) {}
    record BatchOrganizationResult(int selectedCount, int changedCount, long inboxCount) {}
}
