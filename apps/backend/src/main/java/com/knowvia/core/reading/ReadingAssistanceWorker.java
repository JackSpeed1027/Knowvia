package com.knowvia.core.reading;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels;
import com.knowvia.core.webcontent.WebContentService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 后台运行单篇阅读辅助，浏览器关闭不影响生成。 */
@Component
@ConditionalOnProperty(name = "knowvia.reading-assistance.worker-enabled", matchIfMissing = true)
class ReadingAssistanceWorker {
    private final ReadingAssistanceRepository jobs;
    private final WebContentService content;
    private final WorkspaceModels model;
    private final ReadingPrompt prompt;

    ReadingAssistanceWorker(ReadingAssistanceRepository jobs, WebContentService content, WorkspaceModels model, ReadingPrompt prompt) {
        this.jobs = jobs;
        this.content = content;
        this.model = model;
        this.prompt = prompt;
    }

    @Scheduled(fixedDelayString = "${knowvia.reading-assistance.poll-delay-ms:1500}")
    void runOnce() {
        jobs.expireExhaustedClaims();
        jobs.claim().ifPresent(this::generate);
    }

    private void generate(ReadingAssistanceRepository.Job job) {
        var source = content.read(job.workspace(), job.resource());
        if (!job.version().equals(source.bodyVersion())) {
            jobs.finish(job, null, null, "content_changed");
            return;
        }
        try {
            var input = prompt.prepare(source.body(), source.headings().isEmpty());
            // 由任务归属选凭据，不能复用浏览器提交的密钥或其他用户的配置。
            var reply = model.generate(job.workspace(), input.instructions(), input.jsonContent());
            jobs.finish(job, prompt.validate(reply.text(), input), reply.model(), null);
        } catch (ChatModel.Failure failure) {
            jobs.finish(job, null, null, failure.code());
        }
    }
}
