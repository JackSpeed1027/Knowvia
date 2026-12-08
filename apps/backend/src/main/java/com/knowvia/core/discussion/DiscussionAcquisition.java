package com.knowvia.core.discussion;

import java.net.URI;
import java.util.Locale;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** 对现有资料选择可用来源，复用手动导入的校验、持久化和预览链路。 */
@Service
public class DiscussionAcquisition {
    private final GitHubDiscussionConnector github;
    private final DiscussionSnapshots snapshots;

    DiscussionAcquisition(GitHubDiscussionConnector github, DiscussionSnapshots snapshots) {
        this.github = github;
        this.snapshots = snapshots;
    }

    public Capability capability(String storedUrl) {
        URI source = URI.create(storedUrl);
        if (GitHubDiscussionConnector.supports(source)) return new Capability(true, "github_issue");
        String host = source.getHost();
        if (host != null) {
            host = host.toLowerCase(Locale.ROOT);
            if (host.equals("bilibili.com") || host.endsWith(".bilibili.com") || host.equals("b23.tv")) {
                return new Capability(false, "bilibili_unavailable");
            }
        }
        return new Capability(false, "unsupported");
    }

    public Result fetch(UUID space, UUID resource, String storedUrl) {
        if (!capability(storedUrl).available()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "该资料暂无可用的自动获取接口");
        }
        // 外部请求先完成；只有源返回的有效评论才进入数据库事务。
        var page = github.fetch(URI.create(storedUrl));
        if (page.comments().isEmpty()) return new Result(null, false, page.more(), page.skipped());
        String coverage = page.more() || page.skipped() > 0 ? "partial" : "complete";
        var input = DiscussionSnapshots.checked(new DiscussionSnapshots.Import(page.source(), coverage, page.comments()));
        var saved = snapshots.save(space, resource, input);
        snapshots.prepare(space, resource, saved.snapshot().id());
        return new Result(saved.snapshot(), saved.reused(), page.more(), page.skipped());
    }

    public record Capability(boolean available, String source) {}
    public record Result(DiscussionSnapshots.Snapshot snapshot, boolean reused, boolean more, int skipped) {}
}
