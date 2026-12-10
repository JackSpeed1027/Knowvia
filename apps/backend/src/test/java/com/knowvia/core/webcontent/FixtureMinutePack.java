package com.knowvia.core.webcontent;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

/** 模拟供应商结局，走实际的租约回写 SQL；集成测试不消耗百炼额度。 */
public final class FixtureMinutePack {
    private FixtureMinutePack() {}

    public static void fail(JdbcClient jdbc, String resourceId, String checkpoint, String error) {
        var repository = new WebContentRepository(jdbc, new ObjectMapper());
        var job = claim(jdbc, resourceId);
        if (checkpoint != null) assertThat(repository.videoProgress(job, new VideoTranscriptExtractor.Progress(
                "video_cloud_queued", "{\"cloudState\":\"" + checkpoint + "\"}"))).isTrue();
        repository.fail(job, error);
    }

    public static void settle(JdbcClient jdbc, String resourceId, int usageMs) {
        var repository = new WebContentRepository(jdbc, new ObjectMapper());
        var job = claim(jdbc, resourceId);
        var result = new HtmlArticleParser.Article("分钟包验收", "[t=1] 有效语音", "video",
                null, null, List.of(), null, null);
        assertThat(repository.ready(job, result, job.url(), "video_cloud_asr", usageMs)).isTrue();
        // 重复的供应商通知和失效工作进程都不能二次结算。
        assertThat(repository.ready(job, result, job.url(), "video_cloud_asr", usageMs)).isFalse();
    }

    private static WebContentRepository.Job claim(JdbcClient jdbc, String resourceId) {
        var id = UUID.fromString(resourceId);
        var claim = UUID.randomUUID();
        return jdbc.sql("""
                UPDATE web_content w SET status='fetching',claim_id=:claim,lease_until=now()+interval '2 minutes'
                FROM resource r WHERE r.id=w.resource_id AND r.workspace_id=w.workspace_id
                    AND w.resource_id=:id AND w.status='queued' AND w.video_mode='cloud'
                RETURNING w.workspace_id,r.normalized_url,w.video_duration_seconds
                """).param("id", id).param("claim", claim)
                .query((row, index) -> new WebContentRepository.Job(row.getObject("workspace_id", UUID.class),
                        id, claim, row.getString("normalized_url"), null, "cloud", row.getInt("video_duration_seconds"))).single();
    }
}
