package com.knowvia.core.discussion;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class GitHubDiscussionConnectorTest {
    @Test
    void acceptsOnlyPublicIssueAddressesAndBuildsStableLocators() throws Exception {
        assertThat(GitHubDiscussionConnector.supports(URI.create("https://github.com/Org/Repo/issues/17#issuecomment-9"))).isTrue();
        // 解析只允许严格的官方 Issue 路径，非 Issue 页面不能成为评论获取地址。
        for (String url : List.of("https://github.com.evil.test/Org/Repo/issues/17",
                "http://github.com/Org/Repo/issues/17", "https://github.com:8443/Org/Repo/issues/17",
                "https://github.com/Org/../issues/17", "https://github.com/Org/Repo/pull/17")) {
            assertThat(GitHubDiscussionConnector.supports(URI.create(url))).isFalse();
        }
        // 解析器测试使用固定响应，避免依赖共享的公开配额。
        try (var connector = new GitHubDiscussionConnector(new ObjectMapper())) {
            String payload = """
                    [{"id":9,"body":"原始评论","user":{"login":"dev-user"},"html_url":"https://example.test/ignored"},
                     {"id":10,"body":" ","user":null}]
                    """;
            var page = connector.decode(payload.getBytes(StandardCharsets.UTF_8),
                    new GitHubDiscussionConnector.Issue("org", "repo", "17"), true);
            assertThat(page.more()).isTrue();
            assertThat(page.skipped()).isEqualTo(1);
            assertThat(page.comments()).containsExactly(new DiscussionSnapshots.CommentInput("9", null, "原始评论",
                    "dev-user", "https://github.com/org/repo/issues/17#issuecomment-9"));
        }
    }

    @Test
    void savesLimitedPageAndStartsLocalPreparationThroughSharedService() {
        var connector = mock(GitHubDiscussionConnector.class);
        var snapshots = mock(DiscussionSnapshots.class);
        var acquisition = new DiscussionAcquisition(connector, snapshots);
        var url = URI.create("https://github.com/org/repo/issues/17");
        UUID space = UUID.randomUUID();
        UUID resource = UUID.randomUUID();
        var comments = List.of(new DiscussionSnapshots.CommentInput("9", null, "一条评论", null, null));
        when(connector.fetch(url)).thenReturn(new GitHubDiscussionConnector.Page(comments, true, 0, "GitHub Issue #17"));
        var snapshot = new DiscussionSnapshots.Snapshot(UUID.randomUUID(), "GitHub Issue #17", "partial", 1, null);
        when(snapshots.save(space, resource, new DiscussionSnapshots.Import(snapshot.source(), "partial", comments)))
                .thenReturn(new DiscussionSnapshots.ImportResult(snapshot, true));
        assertThat(acquisition.fetch(space, resource, url.toString()))
                .isEqualTo(new DiscussionAcquisition.Result(snapshot, true, true, 0));
        verify(snapshots).prepare(space, resource, snapshot.id());
        assertThat(acquisition.capability("https://www.bilibili.com/video/BV123").source()).isEqualTo("bilibili_unavailable");
    }

    @Test
    void followsOnlyTheSameIssueOnOfficialRepositoryRelocation() {
        // 自定义查询、非官方主机和换成另一个 Issue 的跳转均不能改变获取目标。
        String path = "/repositories/10270250/issues/24502/comments";
        assertThat(GitHubDiscussionConnector.relocatedEndpoint("https://api.github.com" + path + "?per_page=999", "24502"))
                .isEqualTo(URI.create("https://api.github.com" + path + "?per_page=50"));
        assertThat(GitHubDiscussionConnector.relocatedEndpoint("https://other.test" + path, "24502")).isNull();
        assertThat(GitHubDiscussionConnector.relocatedEndpoint("https://api.github.com" + path, "24503")).isNull();
    }

}
