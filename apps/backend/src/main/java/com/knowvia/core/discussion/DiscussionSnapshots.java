package com.knowvia.core.discussion;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;

/** 导入和读取独立的讨论快照。调用方先按已登录账户验证资料归属。 */
@Service
public class DiscussionSnapshots {
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final int MAX_COMMENTS = 2000;
    private final DiscussionSnapshotRepository repository;
    private final ObjectMapper json;

    DiscussionSnapshots(DiscussionSnapshotRepository repository, ObjectMapper json) {
        this.repository = repository;
        this.json = json;
    }

    public Import readImport(InputStream stream) throws IOException {
        // 对分块传输同样限制实际读取字节，并在开启数据库事务前解析和校验。
        byte[] payload = stream.readNBytes(MAX_BYTES + 1);
        if (payload.length > MAX_BYTES) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "JSON 不能超过 2 MiB");
        try {
            var input = (Import) json.readerFor(Import.class).with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                    DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readValue(payload);
            return checked(input);
        } catch (JacksonException invalid) {
            throw bad("评论快照 JSON 格式无效");
        }
    }

    @Transactional
    public ImportResult save(UUID space, UUID resource, Import input) {
        // 储存首份导入的顺序；仅为计算指纹按来源 ID 排序，避免重新排列产生重复快照。
        var sorted = input.comments().stream().sorted(Comparator.comparing(CommentInput::id)).toList();
        var canonical = new Import(input.source(), input.coverage(), sorted);
        String hash = sha256(json.writeValueAsBytes(canonical));
        var created = repository.create(space, resource, input, hash);
        if (created.isEmpty()) return new ImportResult(repository.byHash(space, resource, hash).orElseThrow(), true);
        repository.insertComments(space, resource, created.get().id(), input.comments());
        return new ImportResult(created.get(), false);
    }

    public SnapshotPage list(UUID space, UUID resource, UUID before, int limit) {
        checkLimit(limit);
        if (before != null && !repository.exists(space, resource, before)) throw missing();
        var rows = repository.list(space, resource, before, limit + 1);
        var items = rows.stream().limit(limit).toList();
        return new SnapshotPage(items, rows.size() > limit ? items.getLast().id() : null);
    }

    public CommentPage comments(UUID space, UUID resource, UUID snapshot, int after, int limit) {
        checkLimit(limit);
        if (after < 0) throw bad("评论游标不能小于零");
        if (!repository.exists(space, resource, snapshot)) throw missing();
        var rows = repository.comments(space, resource, snapshot, after, limit + 1);
        var items = rows.stream().limit(limit).toList();
        return new CommentPage(items, rows.size() > limit ? items.getLast().position() : null);
    }

    public PreparationState preparation(UUID space, UUID resource, UUID snapshot) {
        if (!repository.exists(space, resource, snapshot)) throw missing();
        return new PreparationState(repository.preparation(space, resource, snapshot, DiscussionPreparation.VERSION)
                .map(this::decodePreparation).orElse(null));
    }

    public PreparationState prepare(UUID space, UUID resource, UUID snapshot) {
        var previous = preparation(space, resource, snapshot);
        if (previous.report() != null) return previous;
        // 输入在导入时已限制大小。按原始位置计算，从数据库读取快照全量而非信任客户端数量。
        var rows = repository.comments(space, resource, snapshot, 0, MAX_COMMENTS);
        if (rows.isEmpty()) throw missing();
        var report = DiscussionPreparation.prepare(rows);
        String stored = repository.savePreparation(space, resource, snapshot, DiscussionPreparation.VERSION,
                json.writeValueAsString(report)).orElseGet(() ->
                    repository.preparation(space, resource, snapshot, DiscussionPreparation.VERSION).orElseThrow(DiscussionSnapshots::missing));
        return new PreparationState(decodePreparation(stored));
    }

    private DiscussionPreparation.Report decodePreparation(String report) {
        return json.readValue(report, DiscussionPreparation.Report.class);
    }

    private static Import checked(Import input) {
        if (input == null || !validText(input.source(), 120) || input.comments() == null
                || input.comments().isEmpty() || input.comments().size() > MAX_COMMENTS) {
            throw bad("请填写来源并提供 1 至 2000 条评论");
        }
        String coverage = input.coverage() == null ? "unknown" : input.coverage();
        if (!Set.of("unknown", "partial", "complete").contains(coverage)) throw bad("覆盖声明无效");

        var byId = new HashMap<String, CommentInput>();
        for (var comment : input.comments()) {
            if (comment == null || !validId(comment.id()) || !validText(comment.text(), 10_000)
                    || (comment.parentId() != null && !validId(comment.parentId()))
                    || (comment.author() != null && !validText(comment.author(), 240))
                    || (comment.url() != null && !validUrl(comment.url()))) {
                throw bad("评论 ID、正文、作者或来源链接无效");
            }
            if (byId.putIfAbsent(comment.id(), comment) != null) throw bad("同一快照的评论 ID 不能重复");
        }
        // 部分或未知覆盖可能缺父评论，但已导入的回复链必须无环。
        var checked = new HashSet<String>();
        for (var comment : input.comments()) {
            var path = new HashSet<String>();
            String id = comment.id();
            while (id != null && !checked.contains(id)) {
                var linked = byId.get(id);
                if (linked == null) {
                    if (coverage.equals("complete")) throw bad("完整快照缺少父评论");
                    break;
                }
                if (!path.add(id)) throw bad("评论回复关系存在循环");
                id = linked.parentId();
            }
            checked.addAll(path);
        }
        return new Import(input.source().strip(), coverage, List.copyOf(input.comments()));
    }

    private static boolean validId(String id) {
        return validText(id, 160) && id.equals(id.strip());
    }

    private static boolean validText(String value, int limit) {
        return value != null && !value.isBlank() && value.length() <= limit && value.indexOf(0) < 0
                && value.codePoints().noneMatch(code -> code >= Character.MIN_SURROGATE && code <= Character.MAX_SURROGATE);
    }

    private static boolean validUrl(String value) {
        if (!validText(value, 2048)) return false;
        try {
            URI uri = URI.create(value);
            return uri.getHost() != null && uri.getUserInfo() == null && uri.getScheme() != null
                    && Set.of("http", "https").contains(uri.getScheme().toLowerCase(Locale.ROOT));
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException missing) {
            throw new IllegalStateException("SHA-256 不可用", missing);
        }
    }

    private static void checkLimit(int limit) {
        if (limit < 1 || limit > 100) throw bad("分页大小必须是 1 至 100");
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "找不到该资料的评论快照");
    }

    public record Import(String source, String coverage, List<CommentInput> comments) {}
    public record CommentInput(String id, String parentId, String text, String author, String url) {}
    public record Snapshot(UUID id, String source, String coverage, int commentCount, OffsetDateTime importedAt) {}
    public record Comment(int position, String id, String parentId, String text, String author, String url) {}
    public record ImportResult(Snapshot snapshot, boolean reused) {}
    public record SnapshotPage(List<Snapshot> items, UUID nextCursor) {}
    public record CommentPage(List<Comment> items, Integer nextCursor) {}
    public record PreparationState(DiscussionPreparation.Report report) {}
}
