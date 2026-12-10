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
            jobs.finish(job, null, null, new ChatModel.Failure("content_changed"));
            return;
        }
        try {
            // 新任务使用入队时的供应商及模型；仅旧任务在领取后补齐选择。
            var choice = job.provider() == null ? model.choice(job.workspace())
                    : new WorkspaceModels.Choice(job.provider(), job.requestedModel());
            if (choice == null) throw new ChatModel.Failure("not_configured");
            var inputs = "video".equals(source.kind()) ? prompt.prepareVideo(source.body()) : java.util.List.of(
                    new ReadingPrompt.VideoInput(0, prompt.prepare(source.body(), source.headings().isEmpty())));
            // 每个视频时段独立核验段号。全部处理成功后一次性发布完整摘要。
            if (inputs.size() > 12) throw new ChatModel.Failure("reading_input_too_large");
            var summaries = new java.util.ArrayList<String>();
            var points = new java.util.ArrayList<ReadingAssistanceService.Item>();
            var navigation = new java.util.ArrayList<ReadingAssistanceService.Item>();
            String providerModel = null;
            boolean partial = false;
            for (var section : inputs) {
                var input = section.input();
                if (!jobs.phase(job, choice, "waiting_model")) return;
                var reply = model.generate(job.workspace(), choice, input.instructions(), input.jsonContent());
                if (!jobs.phase(job, choice, "validating")) return;
                var result = prompt.validate(reply.text(), input);
                summaries.add(inputs.size() == 1 ? result.summary()
                        : String.format(java.util.Locale.ROOT, "%02d:%02d · %s",
                            section.startSecond() / 60, section.startSecond() % 60, result.summary()));
                points.addAll(result.points().stream().limit(inputs.size() > 1 ? 2 : 6).toList());
                navigation.addAll(result.navigation().stream().limit(inputs.size() > 1 ? 2 : 8).toList());
                partial |= result.partial();
                providerModel = reply.model();
            }
            jobs.finish(job, new ReadingAssistanceService.Result(String.join("\n\n", summaries), points, navigation, partial),
                    providerModel, null);
        } catch (ChatModel.Failure failure) {
            jobs.finish(job, null, null, failure);
        }
    }
}
