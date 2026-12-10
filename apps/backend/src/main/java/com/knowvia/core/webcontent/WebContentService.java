package com.knowvia.core.webcontent;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import com.fasterxml.jackson.annotation.JsonProperty;

/** 正文和整理各自持久化。空间授权由调用方资料库服务完成。 */
@Service
public class WebContentService {
    private final WebContentRepository repository;
    private final CloudVideoSettings cloud;

    WebContentService(WebContentRepository repository, CloudVideoSettings cloud) {
        this.repository = repository;
        this.cloud = cloud;
    }

    public void enqueue(UUID workspaceId, UUID resourceId) {
        repository.enqueue(workspaceId, resourceId);
    }

    public Content read(UUID workspaceId, UUID resourceId) {
        return repository.read(workspaceId, resourceId, cloud.enabled(), cloud.packSeconds())
                .orElseGet(() -> new Content("not_started", null, null, null, null, false, null, null, null, null,
                        List.of(), null, null, null, null, null, null, false, null, null, null));
    }

    public Content requestExtraction(UUID workspaceId, UUID resourceId) {
        repository.enqueue(workspaceId, resourceId);
        repository.retry(workspaceId, resourceId);
        return read(workspaceId, resourceId);
    }

    /** 先预留额度再排队，防止同一资料重复点击或多个用户同时提交时超额。 */
    @Transactional
    public Content requestVideoTranscription(UUID workspaceId, UUID resourceId, String mode) {
        if (!"local".equals(mode) && !"cloud".equals(mode)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if ("cloud".equals(mode)) {
            if (!cloud.enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
            repository.lockCloudAllowance();
        }
        boolean queued = repository.chooseTranscription(workspaceId, resourceId, mode, cloud.allowanceSeconds(), cloud.packSeconds());
        Content current = read(workspaceId, resourceId);
        if (!queued && "cloud".equals(mode) && ("video_cloud_submission_unknown".equals(current.errorCode())
                || "video_cloud_task_unavailable".equals(current.errorCode()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        if (!queued && "cloud".equals(mode) && current.videoDurationSeconds() != null
                && ("awaiting_transcription".equals(current.status()) || ("failed".equals(current.status())
                    && (current.retryAt() == null || !current.retryAt().isAfter(OffsetDateTime.now()))))) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        }
        return current;
    }

    public Map<UUID,String> statuses(UUID workspaceId, List<UUID> ids) {
        return repository.statuses(workspaceId, ids);
    }

    public Map<UUID,String> titles(UUID workspaceId, List<UUID> ids) {
        return repository.titles(workspaceId, ids);
    }

    /** 位置为正文 UTF-16 起始偏移，标题级别沿用原 HTML。 */
    public record Heading(int offset, int level) {}

    /** 测试分钟包按秒展示，当前资料的占用与工作空间合计同时返回。 */
    public record VideoAllowance(long availableSeconds, long reservedSeconds, long usedSeconds,
                                 int resourceReservedSeconds, int resourceUsedSeconds) {}

    public record Content(String status, String title, String body, String sourceUrl, String errorCode,
                          boolean retryable, OffsetDateTime updatedAt, String kind, String author, LocalDate publishedOn,
                          List<Heading> headings, String sourceDescription, OffsetDateTime retryAt, String videoPhase,
                          Integer videoCompletedSeconds, Integer videoTotalSeconds, Integer videoDurationSeconds,
                          boolean videoCloudEnabled, String videoMode, Integer videoCloudUsageMs,
                          VideoAllowance videoAllowance) {
        /** 只对可读正文生成指纹。相同正文重提取后，原有段落编号仍可复用。 */
        @JsonProperty
        public String bodyVersion() {
            if (body == null || body.isBlank()) return null;
            try {
                return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                        .digest(body.getBytes(StandardCharsets.UTF_8)));
            } catch (NoSuchAlgorithmException impossible) {
                throw new IllegalStateException("SHA-256 missing", impossible);
            }
        }
    }
}
