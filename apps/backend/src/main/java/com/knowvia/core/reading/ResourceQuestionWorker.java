package com.knowvia.core.reading;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels;
import com.knowvia.core.webcontent.WebContentService;
import com.knowvia.core.webcontent.VideoSources;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 后台执行已授权的单篇提问。关闭详情或刷新不会中断任务。 */
@Component
@ConditionalOnProperty(name = "knowvia.resource-questions.worker-enabled", matchIfMissing = true)
class ResourceQuestionWorker {
    private final ResourceQuestionRepository questions;
    private final WebContentService content;
    private final WorkspaceModels models;
    private final ResourceQuestionPrompt prompt;

    ResourceQuestionWorker(ResourceQuestionRepository questions, WebContentService content, WorkspaceModels models,
                           ResourceQuestionPrompt prompt) {
        this.questions = questions;
        this.content = content;
        this.models = models;
        this.prompt = prompt;
    }

    @Scheduled(fixedDelayString = "${knowvia.resource-questions.poll-delay-ms:1200}")
    void runOnce() {
        questions.expire();
        questions.claim().ifPresent(this::answer);
    }

    private void answer(ResourceQuestionRepository.Job job) {
        var turn = job.turn();
        var source = content.read(job.workspace(), job.resource());
        // 用户只授权提交当时所见正文。排队期间变更时提示重新提问。
        if (!turn.bodyVersion().equals(source.bodyVersion())) {
            questions.finish(job, null, null, new ChatModel.Failure("content_changed"));
            return;
        }
        try {
            var input = prompt.prepare(source.body(), turn, "video".equals(source.kind()));
            var choice = new WorkspaceModels.Choice(turn.provider(), turn.model());
            var reply = models.generate(job.workspace(), choice, ResourceQuestionPrompt.INSTRUCTIONS, input.json());
            var answer = prompt.validate(reply.text(), input);
            if ("video".equals(source.kind())) answer = locateVideo(answer, source);
            questions.finish(job, answer, reply.model(), null);
        } catch (ChatModel.Failure failure) {
            questions.finish(job, null, null, failure);
        }
    }

    private static ResourceQuestions.Answer locateVideo(ResourceQuestions.Answer answer, WebContentService.Content source) {
        // 验证通过的文字再匹配时间戳。只有时间标记、没有实际语音的引用不算证据。
        var citations = answer.citations().stream().flatMap(citation -> {
            var location = VideoSources.locate(source, citation.paragraph());
            String quote = citation.quote().replaceFirst("^\\[t=\\d{1,5}]\\s*", "");
            return location != null && !quote.isBlank() && location.text().contains(quote)
                    ? java.util.stream.Stream.of(new ResourceQuestions.Citation(citation.paragraph(), quote,
                        location.url(), location.timestamp())) : java.util.stream.Stream.empty();
        }).toList();
        return citations.isEmpty()
                ? new ResourceQuestions.Answer("当前提供的转录没有足够证据回答这个问题。", citations, answer.partial())
                : new ResourceQuestions.Answer(answer.text(), citations, answer.partial());
    }
}
