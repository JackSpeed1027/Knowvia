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
    void includesBeginningMiddleAndEndKeepingOriginalVideoParagraphIds() throws Exception {
        var video = prompt.prepareVideo("[t=0] 前段\n\n[t=940] 中段\n\n[t=2210] 尾段");
        assertThat(video).extracting(ReadingPrompt.VideoInput::startSecond).containsExactly(0, 900, 1800);
        var tail = json.readTree(video.getLast().input().jsonContent()).path("paragraphs").path(0);
        assertThat(tail.path("id").asInt()).isEqualTo(3);
        assertThat(tail.path("text").asString()).contains("尾段");
    }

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
                .isInstanceOfSatisfying(ChatModel.Failure.class,
                        failure -> assertThat(failure.code()).isEqualTo("reading_references_missing"));
    }

    @Test
    void retainsValidPointsWhenOtherReferencesOrNavigationAreInvalid() throws Exception {
        // 坏引用不能获得跳转，合法的数字字符串仍命中原始段落。
        var input = prompt.prepare("第一段\n\n第二段", true);
        var result = prompt.validate("""
                {"summary":"文章梗概","points":[{"text":"合法重点","paragraph":"2"},
                 {"text":"越界重点","paragraph":20},{"text":"分数定位","paragraph":1.8}],
                 "navigation":[{"text":"无效目录","paragraph":9}]}
                """, input);
        assertThat(result.points()).containsExactly(new ReadingAssistanceService.Item("合法重点", 2));
        assertThat(result.navigation()).isEmpty();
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

    @Test
    void readsOneJsonFenceButRejectsTrailingContent() throws Exception {
        // 某些兼容模型只靠提示词输出 JSON，允许完整 Markdown 围栏，拒绝附带内容。
        var input = prompt.prepare("第一段", false);
        String body = "{\"summary\":\"梗概\",\"points\":[{\"text\":\"重点\",\"paragraph\":1}]}";
        assertThat(prompt.validate("```json\n" + body + "\n```", input).points()).hasSize(1);
        assertThatThrownBy(() -> prompt.validate(body + " {}", input)).isInstanceOf(ChatModel.Failure.class);
    }
}
