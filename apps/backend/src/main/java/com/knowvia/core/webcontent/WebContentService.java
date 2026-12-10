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
import com.fasterxml.jackson.annotation.JsonProperty;

/** 正文和整理各自持久化。空间授权由调用方资料库服务完成。 */
@Service
public class WebContentService {
    private final WebContentRepository repository;

    WebContentService(WebContentRepository repository) {
        this.repository = repository;
    }

    public void enqueue(UUID workspaceId, UUID resourceId) {
        repository.enqueue(workspaceId, resourceId);
    }

    public Content read(UUID workspaceId, UUID resourceId) {
        return repository.read(workspaceId, resourceId)
                .orElseGet(() -> new Content("not_started", null, null, null, null, false, null, null, null, null,
                        List.of(), null, null, null, null, null));
    }

    public Content requestExtraction(UUID workspaceId, UUID resourceId) {
        repository.enqueue(workspaceId, resourceId);
        repository.retry(workspaceId, resourceId);
        return read(workspaceId, resourceId);
    }

    public Map<UUID,String> statuses(UUID workspaceId, List<UUID> ids) {
        return repository.statuses(workspaceId, ids);
    }

    public Map<UUID,String> titles(UUID workspaceId, List<UUID> ids) {
        return repository.titles(workspaceId, ids);
    }

    /** 位置为正文 UTF-16 起始偏移，标题级别沿用原 HTML。 */
    public record Heading(int offset, int level) {}

    public record Content(String status, String title, String body, String sourceUrl, String errorCode,
                          boolean retryable, OffsetDateTime updatedAt, String kind, String author, LocalDate publishedOn,
                          List<Heading> headings, String sourceDescription, OffsetDateTime retryAt, String videoPhase,
                          Integer videoCompletedSeconds, Integer videoTotalSeconds) {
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
