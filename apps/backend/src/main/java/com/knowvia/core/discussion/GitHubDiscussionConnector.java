package com.knowvia.core.discussion;

import java.io.IOException;
import java.net.URI;
import java.net.SocketTimeoutException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import jakarta.annotation.PreDestroy;
import org.apache.hc.client5.http.classic.methods.HttpGet;
import org.apache.hc.client5.http.config.ConnectionConfig;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.util.Timeout;
import org.apache.hc.core5.http.ClassicHttpResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 将公开 GitHub Issue 的第一页评论转成既有快照格式。 */
@Component
class GitHubDiscussionConnector implements AutoCloseable {
    private static final String API = "https://api.github.com";
    private static final Pattern ISSUE_PATH = Pattern.compile("/([A-Za-z0-9-]{1,39})/([A-Za-z0-9_.-]{1,100})/issues/([1-9][0-9]{0,17})/?");
    private static final Pattern NEXT_PAGE = Pattern.compile("rel\\s*=\\s*\"next\"", Pattern.CASE_INSENSITIVE);
    private static final Pattern RELOCATED_ISSUE = Pattern.compile("/repositories/[1-9][0-9]{0,18}/issues/([1-9][0-9]{0,17})/comments");
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final int PAGE_SIZE = 50;
    private final ObjectMapper json;
    private final CloseableHttpClient client;
    private final ScheduledExecutorService deadlines = Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().factory());

    GitHubDiscussionConnector(ObjectMapper json) {
        this.json = json;
        var connection = PoolingHttpClientConnectionManagerBuilder.create()
                .setDefaultConnectionConfig(ConnectionConfig.custom()
                        .setConnectTimeout(Timeout.ofSeconds(4)).setSocketTimeout(Timeout.ofSeconds(4)).build())
                .setMaxConnTotal(4).setMaxConnPerRoute(4).build();
        this.client = HttpClients.custom().setConnectionManager(connection).disableRedirectHandling()
                .disableAutomaticRetries().disableCookieManagement().disableContentCompression()
                .setUserAgent("KnowviaDiscussion/1.0")
                .setDefaultRequestConfig(RequestConfig.custom()
                        .setConnectionRequestTimeout(Timeout.ofSeconds(2)).setResponseTimeout(Timeout.ofSeconds(4)).build())
                .build();
    }

    static boolean supports(URI url) {
        return issue(url) != null;
    }

    private static Issue issue(URI url) {
        // 只从已授权资料取严格校验的路径片段，实际 HTTP 请求始终发往固定的官方 API 主机。
        if (!"github.com".equalsIgnoreCase(url.getHost()) || !"https".equalsIgnoreCase(url.getScheme())
                || url.getRawUserInfo() != null || (url.getPort() != -1 && url.getPort() != 443)) return null;
        var match = ISSUE_PATH.matcher(url.getRawPath());
        if (!match.matches() || match.group(2).equals(".") || match.group(2).equals("..")) return null;
        return new Issue(match.group(1).toLowerCase(Locale.ROOT), match.group(2).toLowerCase(Locale.ROOT), match.group(3));
    }

    Page fetch(URI url) {
        var issue = issue(url);
        if (issue == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "该链接未接入公开评论来源");
        return fetch(issue, URI.create(API + issue.apiPath()), true);
    }

    private Page fetch(Issue issue, URI target, boolean allowRelocation) {
        var request = new HttpGet(target);
        request.setHeader("Accept", "application/vnd.github.raw+json");
        request.setHeader("X-GitHub-Api-Version", "2022-11-28");
        // 每次 HTTP 请求均有整体期限。下一页仅记录覆盖状态。
        var deadline = deadlines.schedule(request::cancel, 8, TimeUnit.SECONDS);
        URI relocated;
        try (var response = client.executeOpen(null, request, null)) {
            int code = response.getCode();
            if (code == 200) return readPage(issue, request, response);
            if (allowRelocation && (code == 301 || code == 308)) {
                var location = response.getFirstHeader("Location");
                relocated = location == null ? null : relocatedEndpoint(location.getValue(), issue.number());
                if (relocated == null) throw unavailable();
            } else {
                throw responseFailure(response);
            }
        } catch (IOException failure) {
            if (request.isCancelled() || failure instanceof SocketTimeoutException) {
                throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "读取 GitHub 评论超时");
            }
            throw upstream();
        } finally {
            deadline.cancel(false);
        }
        return fetch(issue, relocated, false);
    }

    /** 仓库迁移只允许一次 GitHub API 同主机的数字仓库跳转，重新构造查询以固定页大小。 */
    static URI relocatedEndpoint(String location, String issueNumber) {
        try {
            URI uri = URI.create(location);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || !"api.github.com".equalsIgnoreCase(uri.getHost())
                    || uri.getRawUserInfo() != null || uri.getPort() != -1) return null;
            var path = RELOCATED_ISSUE.matcher(uri.getRawPath());
            return path.matches() && path.group(1).equals(issueNumber)
                    ? URI.create(API + path.group() + "?per_page=" + PAGE_SIZE) : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private Page readPage(Issue issue, HttpGet request, ClassicHttpResponse response) throws IOException {
        if (response.getEntity() == null) throw upstream();
        var link = response.getFirstHeader("Link");
        try (var stream = response.getEntity().getContent()) {
            byte[] body = stream.readNBytes(MAX_BYTES + 1);
            if (body.length > MAX_BYTES) {
                request.cancel();
                throw upstream();
            }
            return decode(body, issue, link != null && NEXT_PAGE.matcher(link.getValue()).find());
        }
    }

    private static ResponseStatusException responseFailure(ClassicHttpResponse response) {
        int code = response.getCode();
        var quota = response.getFirstHeader("X-RateLimit-Remaining");
        if (code == 429 || (code == 403 && ((quota != null && quota.getValue().equals("0"))
                || response.getFirstHeader("Retry-After") != null))) {
            return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "GitHub 暂时限制了公开接口请求");
        }
        return code == 404 || code == 403 || (code >= 300 && code < 400) ? unavailable() : upstream();
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "该 Issue 暂不可通过公开接口读取");
    }

    Page decode(byte[] body, Issue issue, boolean next) {
        try {
            JsonNode items = json.readTree(body);
            if (items == null || !items.isArray() || items.size() > PAGE_SIZE) throw upstream();
            var comments = new ArrayList<DiscussionSnapshots.CommentInput>();
            for (var item : items) {
                var id = item.path("id");
                if (!id.isIntegralNumber() || !id.canConvertToLong() || id.asLong() <= 0 || !item.path("body").isString()) throw upstream();
                String text = item.path("body").asString();
                // 太长或空白的评论跳过，覆盖标为部分并告知跳过数量，原始文本不截断。
                if (text.isBlank() || text.length() > 10_000 || text.indexOf(0) >= 0) continue;
                String login = item.path("user").path("login").asString("");
                String author = login.matches("[A-Za-z0-9_-]{1,100}(?:\\[bot\\])?") ? login : null;
                String commentId = Long.toString(id.asLong());
                comments.add(new DiscussionSnapshots.CommentInput(commentId, null, text, author,
                        "https://github.com/" + issue.owner() + "/" + issue.repo() + "/issues/" + issue.number() + "#issuecomment-" + commentId));
            }
            return new Page(List.copyOf(comments), next, items.size() - comments.size(), issue.label());
        } catch (JacksonException malformed) {
            throw upstream();
        }
    }

    private static ResponseStatusException upstream() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "暂时无法读取 GitHub 评论");
    }

    @PreDestroy
    @Override
    public void close() throws IOException {
        deadlines.shutdownNow();
        client.close();
    }

    record Issue(String owner, String repo, String number) {
        String apiPath() { return "/repos/" + owner + "/" + repo + "/issues/" + number + "/comments?per_page=" + PAGE_SIZE; }
        String label() { return "GitHub Issue #" + number; }
    }
    record Page(List<DiscussionSnapshots.CommentInput> comments, boolean more, int skipped, String source) {}
}
