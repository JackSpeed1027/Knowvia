package com.knowvia.core.webcontent;

import java.io.IOException;
import java.net.URI;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 每轮领取一条持久任务，下载在领取事务结束后执行。 */
@Component
@ConditionalOnProperty(name = "knowvia.web-content.worker-enabled", matchIfMissing = true)
class WebContentWorker {
    private final WebContentRepository jobs;
    private final WebPageFetcher fetcher;
    private final HtmlArticleParser parser;

    WebContentWorker(WebContentRepository jobs, WebPageFetcher fetcher, HtmlArticleParser parser) {
        this.jobs = jobs;
        this.fetcher = fetcher;
        this.parser = parser;
    }

    @Scheduled(fixedDelayString = "${knowvia.web-content.poll-delay-ms:2000}")
    void runOnce() {
        jobs.expireExhaustedClaims();
        jobs.claim(false).ifPresent(this::extract);
    }

    private void extract(WebContentRepository.Job job) {
        WebPageFetcher.Page page;
        try {
            page = fetcher.download(URI.create(job.url()));
        } catch (WebPageFetcher.RejectedPage rejected) {
            jobs.fail(job, rejected.code());
            return;
        } catch (IOException failure) {
            jobs.fail(job, PublicWebFetcher.failureCode(failure));
            return;
        } catch (IllegalArgumentException failure) {
            jobs.fail(job, "invalid_response");
            return;
        }
        try {
            jobs.ready(job, parser.parse(page), page.source().toString());
        } catch (WebPageFetcher.RejectedPage rejected) {
            jobs.fail(job, rejected.code());
        } catch (IOException | IllegalArgumentException failure) {
            // 已收到网页字节时，解析异常与网络失败分别报告。
            jobs.fail(job, "parse_failed");
        }
    }

}
