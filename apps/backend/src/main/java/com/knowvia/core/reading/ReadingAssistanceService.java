package com.knowvia.core.reading;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import com.knowvia.core.model.WorkspaceModels;
import com.knowvia.core.webcontent.WebContentService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** 编排按资料生成、复用和重新生成。调用方必须先验证资料归属。 */
@Service
public class ReadingAssistanceService {
    private final ReadingAssistanceRepository jobs;
    private final WebContentService content;
    private final WorkspaceModels model;

    ReadingAssistanceService(ReadingAssistanceRepository jobs, WebContentService content, WorkspaceModels model) {
        this.jobs = jobs;
        this.content = content;
        this.model = model;
    }

    public View read(UUID workspace, UUID resource) {
        return view(workspace, resource, content.read(workspace, resource).bodyVersion());
    }

    public View request(UUID workspace, UUID resource, String expectedVersion) {
        var source = content.read(workspace, resource);
        String version = source.bodyVersion();
        // 用户只明确授权发送已打开的正文版本。版本变化时要求重新查看再提交。
        if (version == null || !version.equals(expectedVersion)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "正文已变化或暂无可用正文");
        }
        var choice = model.choice(workspace);
        if (choice != null) {
            jobs.enqueue(workspace, resource, version, source.updatedAt(), choice);
        }
        return read(workspace, resource);
    }

    /** 收藏视频即请求自动摘要。只有已发布的视频转录与当前工作空间配置可入队。 */
    public void requestForVideo(UUID workspace, UUID resource, String version) {
        var source = content.read(workspace, resource);
        if (!"video".equals(source.kind()) || version == null || !version.equals(source.bodyVersion())) return;
        var choice = model.choice(workspace);
        if (choice != null) jobs.enqueue(workspace, resource, version, source.updatedAt(), choice);
    }

    private View view(UUID workspace, UUID resource, String version) {
        var choice = model.choice(workspace);
        boolean configured = choice != null;
        var saved = jobs.find(workspace, resource).orElse(null);
        if (saved == null) {
            return new View("not_started", configured, configured && version != null, null, null, null, version, null);
        }
        boolean stale = !saved.version().equals(version);
        // 旧版把多种输出故障合并成一个错误。升级后让用户显式重试一次并重新计数。
        boolean switched = choice != null && saved.provider() != null &&
                (!choice.provider().equals(saved.provider()) || !Objects.equals(choice.model(), saved.requestedModel()));
        var now = OffsetDateTime.now();
        boolean coolingDown = saved.retryAt() != null && saved.retryAt().isAfter(now) && !switched;
        boolean retryable = "failed".equals(saved.status()) && !coolingDown &&
                (switched || saved.attempts() < 3 || "invalid_output".equals(saved.error()));
        var progress = new Progress(saved.phase(), saved.provider(), saved.requestedModel(), saved.startedAt(),
                saved.updatedAt(), stale ? null : saved.httpStatus(), coolingDown && !stale ? saved.retryAt() : null);
        return new View(stale ? "stale" : saved.status(), configured,
                configured && version != null && (stale || retryable),
                saved.result(), saved.model(), stale ? null : saved.error(), version, progress);
    }

    public record Item(String text, int paragraph) {}
    public record Result(String summary, List<Item> points, List<Item> navigation, boolean partial) {}
    public record View(String status, boolean configured, boolean canGenerate, Result result, String model,
                       String errorCode, String currentBodyVersion, Progress progress) {}
    public record Progress(String phase, String provider, String requestedModel, OffsetDateTime startedAt,
                           OffsetDateTime updatedAt, Integer httpStatus, OffsetDateTime retryAt) {}
}
