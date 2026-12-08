package com.knowvia.core.discussion;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DiscussionPreparationTest {
    @Test
    void preservesContextAndShortMinorityViews() {
        // 父评论即使只有表情也可承载讨论关系，短的负面回复和跨串相同意见仍保留。
        String longerText = "这里的方法在数据导入时应该选择第一条作为唯一引用，但后续需要核对另一篇的限制与版本条件";
        var rows = List.of(comment("root", null, "😂"), comment("opinion", "root", "不同意"),
                comment("other", null, "另一个讨论串"), comment("repeated", "root", "  不同意  "),
                comment("sameElsewhere", "other", "不同意"), comment("emoji", "root", "😂😂"),
                comment("corrupted", null, "\uFFFD\uFFFD\uFFFD"), comment("ad", null, "加微信 代理返利"),
                comment("long", null, longerText + "。"), comment("near", null, longerText + "！！"));
        var report = DiscussionPreparation.prepare(rows);
        assertThat(report).isEqualTo(DiscussionPreparation.prepare(rows));
        assertThat(report.total()).isEqualTo(10);
        assertThat(report.replies()).isEqualTo(4);
        assertThat(report.eligible()).isEqualTo(5);
        assertThat(report.eligibleReplies()).isEqualTo(2);
        assertThat(report.exclusions()).containsExactly(
                new DiscussionPreparation.Exclusion("repeated", "duplicate"),
                new DiscussionPreparation.Exclusion("emoji", "no_readable_text"),
                new DiscussionPreparation.Exclusion("corrupted", "corrupted"),
                new DiscussionPreparation.Exclusion("ad", "obvious_ad"),
                new DiscussionPreparation.Exclusion("near", "near_duplicate"));
        assertThat(report.estimate().lowerTokens()).isPositive().isLessThan(report.estimate().upperTokens());
    }

    private static DiscussionSnapshots.Comment comment(String id, String parent, String text) {
        return new DiscussionSnapshots.Comment(0, id, parent, text, null, null);
    }
}
