package com.knowvia.core.reading;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static com.knowvia.core.reading.ResourceQuestions.*;
import static org.assertj.core.api.Assertions.assertThat;

class ResourceQuestionPromptTest {
    private final ResourceQuestionPrompt prompt = new ResourceQuestionPrompt(new ObjectMapper());

    @Test
    void matchesKeywordsNearTheEndOfAFullVideoTranscript() throws Exception {
        // 大量开头填满以前的窗口。唯一证据在末段且必须保留原编号。
        String body = "[t=0] 介绍。\n\n".repeat(3000) + "[t=2350] docker-compose 启动服务。";
        var turn = new Turn(UUID.randomUUID(), "v1", "后半段怎么用 docker-compose？", null,
                "deepseek", "test", "queued", null, null, null, null, null, true);
        var input = prompt.prepare(body, turn, true);
        assertThat(input.partial()).isTrue();
        assertThat(input.references().get(3001)).contains("docker-compose");
    }

    @Test
    void prioritizesSelectedParagraphAndRejectsUnsupportedQuotes() throws Exception {
        // 选段在默认检测范围之后，仍要发送实际这段并保留原始编号。
        String article = "甲".repeat(30_000) + "\n\n真正的依据在第二段。";
        var selection = new Selection(2, "真正的依据");
        var input = prompt.prepare(article, turn(selection));
        assertThat(ResourceQuestionPrompt.validSelection(article, selection)).isTrue();
        assertThat(ResourceQuestionPrompt.validSelection(article, new Selection(1, selection.text()))).isFalse();
        assertThat(input.partial()).isTrue();
        assertThat(input.references().get(2)).isEqualTo("真正的依据在第二段。");
        var result = prompt.validate("""
                {"answer":"有一条证据。","citations":[{"paragraph":2,"quote":"真正的依据"},
                 {"paragraph":1,"quote":"真正的依据"}]}
                """, input);
        assertThat(result.citations()).containsExactly(new Citation(2, "真正的依据"));
    }

    @Test
    void returnsInsufficientEvidenceWhenTheModelCannotCiteTheSuppliedText() throws Exception {
        var input = prompt.prepare("唯一的原文。", turn(null));
        var result = prompt.validate("""
                {"answer":"模型补充了外部信息。","citations":[{"paragraph":1,"quote":"不存在的句子"}]}
                """, input);
        assertThat(result.citations()).isEmpty();
        assertThat(result.text()).contains("没有足够证据").doesNotContain("外部信息");
    }

    private static Turn turn(Selection selection) {
        return new Turn(UUID.randomUUID(), "v1", "证据在哪里？", selection, "deepseek", "test",
                "queued", null, null, null, null, null, true);
    }
}
