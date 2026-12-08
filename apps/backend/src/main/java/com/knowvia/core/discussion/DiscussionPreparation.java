package com.knowvia.core.discussion;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** 本地规则只标记高置信度排除项。保留原始正文，从不调用模型或访问外站。 */
final class DiscussionPreparation {
    static final String VERSION = "local-v1";
    private static final Pattern SPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private static final Pattern TAIL = Pattern.compile("[.!?。！？…]+$");
    private static final Pattern AD = Pattern.compile("^(?:加微信|加微|加群|扫码进群)\\s*[:：]?(?=.{0,80}(?:代理返利|日赚\\d|兼职日结)).*",
            Pattern.DOTALL);

    private DiscussionPreparation() {}

    static Report prepare(List<DiscussionSnapshots.Comment> comments) {
        var parents = new HashSet<String>();
        for (var comment : comments) if (comment.parentId() != null) parents.add(comment.parentId());
        var exact = new HashSet<ThreadText>();
        var similar = new HashSet<ThreadText>();
        var excluded = new ArrayList<Exclusion>();
        var material = new Material();
        int replies = 0;
        int eligibleReplies = 0;
        for (var comment : comments) {
            if (comment.parentId() != null) replies++;
            String text = normalize(comment.text());
            String reason = exclusionReason(comment, text, parents, exact, similar);
            if (reason != null) {
                excluded.add(new Exclusion(comment.id(), reason));
                continue;
            }
            if (comment.parentId() != null) eligibleReplies++;
            material.add(text, comment);
        }
        return new Report(VERSION, comments.size(), replies, comments.size() - excluded.size(), eligibleReplies,
                List.copyOf(excluded), material.estimate());
    }

    private static String exclusionReason(DiscussionSnapshots.Comment comment, String text, Set<String> parents,
                                          Set<ThreadText> exact, Set<ThreadText> similar) {
        // 父评论提供回复语境；跨父评论的相同短句可能代表不同观点，不跨讨论串合并。
        if (parents.contains(comment.id())) return null;
        if (text.isBlank() || isEmojiOnly(text)) return "no_readable_text";
        int replacements = (int) text.codePoints().filter(code -> code == '\uFFFD').count();
        if (replacements >= 3 && replacements * 3 >= text.codePointCount(0, text.length())) return "corrupted";
        if (AD.matcher(text).find()) return "obvious_ad";
        if (!exact.add(new ThreadText(comment.parentId(), text))) return "duplicate";
        // 近似仅忽略较长句子的句尾标点，保留句中否定、标识符和数值。
        String near = TAIL.matcher(text).replaceFirst("").stripTrailing();
        if (near.codePointCount(0, near.length()) >= 40 && !similar.add(new ThreadText(comment.parentId(), near))) {
            return "near_duplicate";
        }
        return null;
    }

    static String normalize(String input) {
        String text = Normalizer.normalize(input, Normalizer.Form.NFKC);
        return SPACE.matcher(text).replaceAll(" ").strip();
    }

    private static boolean isEmojiOnly(String value) {
        if (value.codePoints().noneMatch(Character::isEmoji)) return false;
        return value.codePoints().allMatch(code -> !Character.isLetterOrDigit(code)
                && (Character.isEmoji(code) || Character.isEmojiComponent(code) || Character.isWhitespace(code)));
    }

    private record ThreadText(String parentId, String text) {}

    private static final class Material {
        private int codePoints;
        private int ascii;
        private int other;
        private int rows;

        void add(String text, DiscussionSnapshots.Comment comment) {
            codePoints += text.codePointCount(0, text.length());
            count(text);
            count(comment.id());
            if (comment.parentId() != null) count(comment.parentId());
            rows++;
        }

        private void count(String value) {
            int asciiCount = (int) value.codePoints().filter(code -> code < 128).count();
            ascii += asciiCount;
            other += value.codePointCount(0, value.length()) - asciiCount;
        }

        Estimate estimate() {
            // 按字符类型和记录标记开销估算。执行分析前按实际选区和模型请求契约重算。
            int lower = (ascii + 3) / 4 + other + rows * 8;
            int upper = (ascii + 1) / 2 + other * 4 + rows * 20;
            return new Estimate(codePoints, lower, upper);
        }
    }

    public record Exclusion(String commentId, String reason) {}
    public record Estimate(int textCharacters, int lowerTokens, int upperTokens) {}
    public record Report(String rulesVersion, int total, int replies, int eligible, int eligibleReplies,
                         List<Exclusion> exclusions, Estimate estimate) {}
}
