package com.knowvia.core.reading;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import java.util.List;
import javax.imageio.ImageIO;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 端到端接口测试使用真实 JPEG 但不连 B 站或视觉供应商。抽帧由 Python 回归覆盖。 */
@TestConfiguration(proxyBeanMethods = false)
public class FixtureVisualCapture {
    @Bean
    @Primary
    VideoFrameCapture fixtureCapture() throws Exception {
        var image = new BufferedImage(80, 60, BufferedImage.TYPE_INT_RGB);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "jpeg", bytes);
        String jpeg = Base64.getEncoder().encodeToString(bytes.toByteArray());
        var engine = mock(VideoFrameCapture.class);
        when(engine.capture(anyString(), anyList())).thenAnswer(call -> {
            List<VideoVisualReports.Candidate> candidates = call.getArgument(1);
            var candidate = candidates.getFirst();
            return new VideoFrameCapture.Result(List.of(new VideoFrameCapture.Frame(candidate,
                    candidate.second() * 1000 + 120, jpeg, null)), null);
        });
        return engine;
    }
}
