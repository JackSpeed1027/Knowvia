package com.knowvia.core.webcontent;

import com.knowvia.core.reading.ReadingAssistanceService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** 视频使用独立轮询，长时间转写不会阻塞普通网页的领取。 */
@Component
@ConditionalOnProperty(name = "knowvia.web-content.worker-enabled", matchIfMissing = true)
class VideoContentWorker {
    private final WebContentRepository jobs;
    private final WebContentService content;
    private final VideoTranscriptExtractor extractor;
    private final ReadingAssistanceService reading;
    private final TransactionTemplate transactions;

    VideoContentWorker(WebContentRepository jobs, WebContentService content, VideoTranscriptExtractor extractor,
                       ReadingAssistanceService reading, TransactionTemplate transactions) {
        this.jobs = jobs;
        this.content = content;
        this.extractor = extractor;
        this.reading = reading;
        this.transactions = transactions;
    }

    @Scheduled(fixedDelayString = "${knowvia.video.poll-delay-ms:2500}")
    void runOnce() {
        extractor.pruneAudio();
        jobs.claim(true).ifPresent(this::process);
    }

    private void process(WebContentRepository.Job job) {
        var result = extractor.extract(job, progress -> jobs.videoProgress(job, progress));
        if (result.error() != null) {
            jobs.fail(job, result.error());
            return;
        }
        if ("video_choice".equals(result.source())) {
            jobs.awaitTranscription(job, result);
            return;
        }
        // 取源及转写均在事务外。有效领取者同时发布转录与摘要任务，避免进程中断留下半完成记录。
        Boolean published = transactions.execute(status -> {
            if (!jobs.ready(job, result.article(), result.sourceUrl(), result.source(), result.usageMs())) return false;
            String version = content.read(job.workspaceId(), job.resourceId()).bodyVersion();
            reading.requestForVideo(job.workspaceId(), job.resourceId(), version);
            return true;
        });
        if (Boolean.TRUE.equals(published)) extractor.clearAudio(job);
    }
}
