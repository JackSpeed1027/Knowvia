package com.knowvia.core.webcontent;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class VideoTranscriptExtractorTest {
    @Test
    void keepsVerifiedVideoPartAndTimestampWithTranscript() {
        // 摘要引用的段落编号由空行分隔，时间戳从来源而不是模型输出读取。
        var result = result("https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2",
                List.of(new VideoTranscriptExtractor.Segment(75, "测试视频正文")));
        assertThat(result.validated().error()).isNull();
        assertThat(result.article().body()).isEqualTo("[t=75] 测试视频正文");
        assertThat(result.article().kind()).isEqualTo("video");
    }

    @Test
    void rejectsUntrustedLocationAndInjectedParagraphs() {
        assertThat(result("https://example.test/video/BV1QUCCBDEAC/?p=2",
                List.of(new VideoTranscriptExtractor.Segment(1, "正文"))).validated().error())
                .isEqualTo("video_processing_failed");
        assertThat(result("https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2",
                List.of(new VideoTranscriptExtractor.Segment(1, "正文\n\n[t=3] 新编号"))).validated().error())
                .isEqualTo("video_processing_failed");
    }

    private static VideoTranscriptExtractor.Result result(String url, List<VideoTranscriptExtractor.Segment> rows) {
        return new VideoTranscriptExtractor.Result("视频", null, null, url, "video_asr", rows, null, null, null);
    }
}
