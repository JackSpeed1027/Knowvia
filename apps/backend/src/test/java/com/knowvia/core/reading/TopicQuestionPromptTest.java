package com.knowvia.core.reading;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

class TopicQuestionPromptTest {
    private final TopicQuestionPrompt prompt = new TopicQuestionPrompt(new ObjectMapper());

    @Test
    void acceptsOnlyQuotesActuallySubmittedForTheNamedSource() throws Exception {
        // 第一篇超出预算的文本和属于另一篇的引文都不能充当有效证据。
        var first = new TopicQuestions.Source(UUID.randomUUID(), "材料甲", "version-a");
        var second = new TopicQuestions.Source(UUID.randomUUID(), "材料乙", "version-b");
        var input = prompt.prepare("两篇有什么不同？", List.of(
                new TopicQuestionPrompt.Document(first, "甲".repeat(12_000) + "\n\n预算外句子"),
                new TopicQuestionPrompt.Document(second, "乙的第一段\n\n乙的第二段")));
        var answer = prompt.validate("""
                {"answer":"模型提出比较。","citations":[
                  {"source":1,"paragraph":2,"quote":"预算外句子"},
                  {"source":1,"paragraph":1,"quote":"乙的第一段"},
                  {"source":2,"paragraph":2,"quote":"乙的第二段"}]}
                """, input);
        assertThat(answer.partial()).isTrue();
        assertThat(answer.insufficient()).isTrue();
        assertThat(answer.citations()).containsExactly(new TopicQuestions.Citation(second, 2, "乙的第二段"));
    }
}
