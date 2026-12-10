package com.knowvia.core.webcontent;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class VideoSourcesTest {
    @Test
    void resolvesTheExactPartAndSecondFromTheRequestedParagraph() {
        var source = content("https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2");
        assertThat(VideoSources.locate(source, 2)).isEqualTo(new VideoSources.Location(
                source.sourceUrl() + "&t=75", "01:15", "第二段原始转录", 75));
        assertThat(VideoSources.locate(source, 3)).isNull();
    }

    @Test
    void refusesNonCanonicalSourceAndOutOfRangeTimestamp() {
        assertThat(VideoSources.locate(content("https://www.bilibili.com.evil.test/video/BV1QUCCBDEAC/?p=2"), 2)).isNull();
        assertThat(VideoSources.locate(content("https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2"), 1)).isNull();
    }

    private static WebContentService.Content content(String url) {
        return new WebContentService.Content("ready", "测试视频", "[t=99999] 越界时间\n\n[t=75] 第二段原始转录",
                url, null, false, null, "video", null, null, List.of(), null, null, "video_asr", null, null,
                null, false, null, null, null);
    }
}
