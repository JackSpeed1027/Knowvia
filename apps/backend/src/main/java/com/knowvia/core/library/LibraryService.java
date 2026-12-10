package com.knowvia.core.library;

import com.knowvia.core.webcontent.WebContentService;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static com.knowvia.core.library.LibraryModels.*;

/** 资料库业务规则与事务边界，协调空间授权、链接复用和分类写入。 */
@Service
class LibraryService {
    private final LibraryRepository repository;
    private final WebContentService webContent;

    LibraryService(LibraryRepository repository, WebContentService webContent) {
        this.repository = repository;
        this.webContent = webContent;
    }

    public List<Folder> folders(UUID workspaceId, String principal) {
        requireWorkspace(workspaceId, principal);
        return repository.folders(workspaceId);
    }

    @Transactional
    public Folder createFolder(UUID workspaceId, String principal, NewFolder input) {
        requireWorkspace(workspaceId, principal);
        if (input.parentId() != null && !repository.ownsFolders(workspaceId, List.of(input.parentId()))) {
            throw missing();
        }

        var folder = new Folder(UUID.randomUUID(), input.parentId(), requiredName(input.name()));
        if (!repository.insertFolder(workspaceId, folder)) throw conflict("同级专题名称已存在");
        return folder;
    }

    public List<Tag> tags(UUID workspaceId, String principal) {
        requireWorkspace(workspaceId, principal);
        return repository.tags(workspaceId);
    }

    @Transactional
    public Tag createTag(UUID workspaceId, String principal, NewTag input) {
        requireWorkspace(workspaceId, principal);
        var tag = new Tag(UUID.randomUUID(), requiredName(input.name()));
        if (!repository.insertTag(workspaceId, tag, tag.name().toLowerCase(Locale.ROOT))) {
            throw conflict("标签名称已存在");
        }
        return tag;
    }

    @Transactional
    public SavedResource saveBookmark(UUID workspaceId, String principal, Bookmark input) {
        requireWorkspace(workspaceId, principal);
        String url = input.url() == null ? "" : input.url().strip();
        String normalized = normalizedUrl(url);
        String title = input.title() == null ? "" : input.title().strip();
        if (title.length() > 300 || title.indexOf(0) >= 0) throw invalid("标题不能超过 300 个 UTF-16 字符");
        if (title.isEmpty()) title = normalized.substring(0, Math.min(300, normalized.length()));

        // 唯一约束处理并发收藏。命中时复用原资料，保留其标题、归类和状态。
        String hash = hash(normalized);
        var created = repository.insertResource(workspaceId, url, normalized, hash, title);
        if (created.isPresent()) {
            // 收藏和首次排队一起提交。重复收藏保留正文及现有任务状态。
            var resource = created.get();
            webContent.enqueue(workspaceId, resource.id());
            return new SavedResource(resource, false);
        }

        // 哈希用于固定长度的唯一索引，仍比较完整规范 URL，避免误认成同一资料。
        var existing = repository.findByHash(workspaceId, hash);
        if (!existing.normalizedUrl().equals(normalized)) throw conflict("链接标识冲突");
        return new SavedResource(existing.resource(), true);
    }

    /** 提供一类数组即替换该类关系，传空清空，省略时沿用现有关系。 */
    @Transactional
    public Classification editClassification(UUID workspaceId, String principal, UUID resourceId, ClassificationEdit edit) {
        requireWorkspace(workspaceId, principal);
        if (edit.version() == null || edit.version() < 0 || (edit.folderIds() == null && edit.tagIds() == null)) {
            throw invalid("请提供资料版本及至少一种分类");
        }
        List<UUID> folderIds = validatedIds(edit.folderIds());
        List<UUID> tagIds = validatedIds(edit.tagIds());

        // 持有资料行锁直到两类关联更新完成。旧版本和越权关联都在写入前拒绝。
        var resource = repository.lockResource(workspaceId, resourceId).orElseThrow(LibraryService::missing);
        if (resource.version() != edit.version()) throw conflict("资料版本已变更");
        if ((folderIds != null && !repository.ownsFolders(workspaceId, folderIds))
                || (tagIds != null && !repository.ownsTags(workspaceId, tagIds))) {
            throw missing();
        }
        if (folderIds != null) repository.replaceFolders(workspaceId, resourceId, folderIds);
        if (tagIds != null) repository.replaceTags(workspaceId, resourceId, tagIds);
        return repository.classification(workspaceId, repository.advanceVersion(workspaceId, resourceId));
    }

    /** 列表和数量使用同一事务快照，分页游标取当前页最后一条资料的 ID。 */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResourcePage list(UUID workspaceId, String principal, boolean inboxOnly,
                             UUID folderId, UUID tagId, UUID cursor, int limit) {
        requireWorkspace(workspaceId, principal);
        if (limit < 1 || limit > 100) throw invalid("分页大小须为 1 至 100");
        if (cursor != null && repository.findResource(workspaceId, cursor).isEmpty()) throw missing();
        // 专题和标签限定列表，侧栏计数仍代表整个空间的待整理总数。
        if ((folderId != null && !repository.ownsFolders(workspaceId, List.of(folderId)))
                || (tagId != null && !repository.ownsTags(workspaceId, List.of(tagId)))) {
            throw missing();
        }
        var rows = repository.listResources(workspaceId, inboxOnly, folderId, tagId, cursor, limit + 1);
        var items = rows.size() > limit ? rows.subList(0, limit) : rows;
        UUID next = rows.size() > limit ? items.getLast().id() : null;
        var ids = items.stream().map(Resource::id).toList();
        return new ResourcePage(items, next, repository.inboxCount(workspaceId),
                webContent.statuses(workspaceId, ids), webContent.titles(workspaceId, ids));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Classification detail(UUID workspaceId, String principal, UUID resourceId) {
        requireWorkspace(workspaceId, principal);
        var resource = repository.findResource(workspaceId, resourceId).orElseThrow(LibraryService::missing);
        return repository.classification(workspaceId, resource);
    }

    public WebContentService.Content content(UUID workspaceId, String principal, UUID resourceId) {
        requireResource(workspaceId, principal, resourceId);
        return webContent.read(workspaceId, resourceId);
    }

    @Transactional
    public WebContentService.Content requestExtraction(UUID workspaceId, String principal, UUID resourceId) {
        requireResource(workspaceId, principal, resourceId);
        return webContent.requestExtraction(workspaceId, resourceId);
    }

    public WebContentService.Content transcribeVideo(UUID workspaceId, String principal, UUID resourceId, String mode) {
        requireResource(workspaceId, principal, resourceId);
        return webContent.requestVideoTranscription(workspaceId, resourceId, mode);
    }

    /** 内容衍生接口共享工作空间与资料的两层归属校验。 */
    void requireResource(UUID workspaceId, String principal, UUID resourceId) {
        requireWorkspace(workspaceId, principal);
        repository.findResource(workspaceId, resourceId).orElseThrow(LibraryService::missing);
    }

    @Transactional
    public OrganizationResult complete(UUID workspaceId, String principal, UUID resourceId, UUID destination) {
        requireWorkspace(workspaceId, principal);
        var resource = repository.lockResource(workspaceId, resourceId).orElseThrow(LibraryService::missing);
        validateDestination(workspaceId, destination);
        var completed = completeIfPending(workspaceId, resource, destination);
        return organizationResult(workspaceId, resource, completed);
    }

    @Transactional
    public BatchOrganizationResult completeBatch(UUID workspaceId, String principal, BatchOrganization input) {
        requireWorkspace(workspaceId, principal);
        var ids = validatedIds(input.resourceIds());
        if (ids == null || ids.isEmpty()) throw invalid("请选择至少一条资料");
        var resources = repository.lockResources(workspaceId, ids);
        // 全部记录和目标专题都验证后才开始写入。任何异常使整批回滚。
        if (resources.size() != ids.size()) throw missing();
        validateDestination(workspaceId, input.destinationFolderId());
        int changed = 0;
        for (var resource : resources) {
            var completed = completeIfPending(workspaceId, resource, input.destinationFolderId());
            if (completed.version() != resource.version()) changed++;
        }
        return new BatchOrganizationResult(ids.size(), changed, repository.inboxCount(workspaceId));
    }

    @Transactional
    public OrganizationResult returnToInbox(UUID workspaceId, String principal, UUID resourceId) {
        requireWorkspace(workspaceId, principal);
        var current = repository.lockResource(workspaceId, resourceId).orElseThrow(LibraryService::missing);
        var pending = current.organizationStatus().equals("pending")
                ? current : repository.changeOrganizationStatus(workspaceId, resourceId, "pending");
        return organizationResult(workspaceId, current, pending);
    }

    private Resource completeIfPending(UUID workspaceId, Resource current, UUID destination) {
        // 重复完成不再移动资料或增加版本。普通完成允许保留空分类。
        if (current.organizationStatus().equals("organized")) return current;
        if (destination != null) repository.replaceFolders(workspaceId, current.id(), List.of(destination));
        return repository.changeOrganizationStatus(workspaceId, current.id(), "organized");
    }

    private void validateDestination(UUID workspaceId, UUID destination) {
        if (destination != null && !repository.ownsFolders(workspaceId, List.of(destination))) throw missing();
    }

    private OrganizationResult organizationResult(UUID workspaceId, Resource before, Resource after) {
        return new OrganizationResult(repository.classification(workspaceId, after),
                before.version() == after.version() ? 0 : 1, repository.inboxCount(workspaceId));
    }

    /** 校验专题时沿用资料分类的空间边界。调用方先检查会话归属。 */
    void requireFolder(UUID workspaceId, UUID folder) {
        if (!repository.ownsFolders(workspaceId, List.of(folder))) throw missing();
    }

    void requireWorkspace(UUID workspaceId, String principal) {
        // 路径里的空间 ID 由调用方提供，必须用服务端会话身份核验。
        if (!repository.ownsWorkspace(workspaceId, principal)) throw missing();
    }

    private static List<UUID> validatedIds(List<UUID> ids) {
        if (ids == null) return null;
        if (ids.size() > 100 || ids.stream().anyMatch(Objects::isNull)) {
            throw invalid("分类列表无效或超过 100 项");
        }
        return ids.stream().distinct().toList();
    }

    private static String requiredName(String value) {
        String name = value == null ? "" : value.strip();
        if (name.isEmpty() || name.length() > 120 || name.indexOf(0) >= 0) {
            throw invalid("名称不能为空或超过 120 个 UTF-16 字符");
        }
        return name;
    }

    private static String normalizedUrl(String value) {
        if (value.isEmpty() || value.length() > 4096) throw invalid("请提供有效的 HTTP(S) 链接");
        try {
            var uri = new URI(value);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            int port = uri.getPort();
            if (scheme == null || host == null || uri.getRawUserInfo() != null || port == 0 || port > 65535) {
                throw invalid("请提供有效且不含凭据的 HTTP(S) 链接");
            }
            scheme = scheme.toLowerCase(Locale.ROOT);
            if (!scheme.equals("http") && !scheme.equals("https")) throw invalid("仅支持 HTTP(S) 链接");
            boolean defaultPort = port == -1 || (scheme.equals("http") && port == 80)
                    || (scheme.equals("https") && port == 443);
            String authority = host.toLowerCase(Locale.ROOT) + (defaultPort ? "" : ":" + port);
            String path = uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
            String query = uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery();
            // 丢弃页面片段，同时保留路径大小写、查询参数顺序和原有转义。
            return new URI(scheme + "://" + authority + path + query).toASCIIString();
        } catch (URISyntaxException failure) {
            throw invalid("请提供有效的 HTTP(S) 链接");
        }
    }

    private static String hash(String normalizedUrl) {
        try {
            byte[] bytes = normalizedUrl.getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "工作空间或记录不存在");
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
