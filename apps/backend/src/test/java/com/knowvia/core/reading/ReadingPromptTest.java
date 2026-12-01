package com.knowvia.core.reading;

import com.knowvia.core.model.ChatModel;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ReadingPromptTest {
    private final ObjectMapper json = new ObjectMapper();
    private final ReadingPrompt prompt = new ReadingPrompt(json);

    @Test
    void preservesParagraphNumbersAndRejectsLinksOutsideModelInput() throws Exception {
        // 空段仍占用阅读视图中的位置，定位应跳到真正的第三段。
        var input = prompt.prepare("开头\n\n\n\n可回到正文核对的句子。", true);
        var paragraphs = json.readTree(input.jsonContent()).path("paragraphs");
        assertThat(paragraphs.path(1).path("id").asInt()).isEqualTo(3);
        String reply = """
                {"summary":"内容梗概","points":[{"text":"核对这句话","paragraph":3}],
                 "navigation":[{"text":"阅读入口","paragraph":1}]}
                """;
        var result = prompt.validate(reply, input);
        assertThat(result.points().getFirst().paragraph()).isEqualTo(3);
        assertThat(result.navigation()).hasSize(1);
        assertThatThrownBy(() -> prompt.validate(reply.replace(":3", ":2"), input))
                .isInstanceOfSatisfying(ChatModel.Failure.class, failure -> assertThat(failure.code()).isEqualTo("invalid_output"));
    }

    @Test
    void marksPartialInputAndUsesOriginalOutlineWhenPresent() throws Exception {
        // Unicode 截断不能拆开字符，模型生成导航不能替换原文目录。
        var input = prompt.prepare("字".repeat(23_999) + "😀未发送\n\n尾段", false);
        String paragraph = json.readTree(input.jsonContent()).path("paragraphs").path(0).path("text").asString();
        assertThat(paragraph).endsWith("😀");
        var result = prompt.validate("""
                {"summary":"梗概","points":[{"text":"重点","paragraph":1}],"navigation":[{"text":"忽略","paragraph":1}]}
                """, input);
        assertThat(result.partial()).isTrue();
        assertThat(result.navigation()).isEmpty();
    }
}
