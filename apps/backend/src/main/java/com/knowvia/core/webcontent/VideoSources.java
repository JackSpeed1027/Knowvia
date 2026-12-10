package com.knowvia.core.webcontent;

import java.util.Locale;
import java.util.regex.Pattern;

/** 视频定位来自持久化的转录段落与规范分 P 链接，模型不能指定 URL。 */
public final class VideoSources {
    private static final Pattern TRANSCRIPT = Pattern.compile("\\[t=(\\d{1,5})] (.+)");
    private static final Pattern SOURCE = Pattern.compile("https://www\\.bilibili\\.com/video/BV[A-Za-z0-9]{10}/\\?p=[1-9][0-9]{0,3}");

    private VideoSources() {}

    public static Location locate(WebContentService.Content source, int paragraph) {
        if (!"video".equals(source.kind()) || source.body() == null || !canonical(source.sourceUrl())) return null;
        String[] paragraphs = source.body().split("\n\n", -1);
        if (paragraph < 1 || paragraph > paragraphs.length) return null;
        var match = TRANSCRIPT.matcher(paragraphs[paragraph - 1]);
        if (!match.matches()) return null;
        int seconds = Integer.parseInt(match.group(1));
        if (seconds > 86400) return null;
        return new Location(source.sourceUrl() + "&t=" + seconds, timestamp(seconds), match.group(2), seconds);
    }

    public static boolean canonical(String url) { return url != null && SOURCE.matcher(url).matches(); }

    public static String timestamp(int seconds) {
        return String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60);
    }

    public record Location(String url, String timestamp, String text, int seconds) {}
}
