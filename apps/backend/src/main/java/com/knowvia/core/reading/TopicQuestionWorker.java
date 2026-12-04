package com.knowvia.core.reading;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 关闭专题页后继续处理，任务状态保存在 PostgreSQL。 */
@Component
@ConditionalOnProperty(name = "knowvia.topic-questions.worker-enabled", matchIfMissing = true)
class TopicQuestionWorker {
    private final TopicQuestions questions;

    TopicQuestionWorker(TopicQuestions questions) {
        this.questions = questions;
    }

    @Scheduled(fixedDelayString = "${knowvia.topic-questions.poll-delay-ms:1200}")
    void work() {
        questions.work();
    }
}
