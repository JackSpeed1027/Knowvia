package com.knowvia.core.webcontent;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.parser.Parser;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static com.knowvia.core.webcontent.WebPageFetcher.RejectedPage;

/** 以语义正文区域为主提取段落。输出是纯文本，浏览器无需执行站点 HTML。 */
@Component
class HtmlArticleParser {
    private static final int MAX_BODY = 100_000;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String BODY_REGIONS = "[itemprop=articleBody],.entry-content,.post-content,.post__content,.article-content";

    Article parse(WebPageFetcher.Page page) throws IOException, RejectedPage {
        var document = Jsoup.parse(new ByteArrayInputStream(page.bytes()), page.charset(), page.source().toString());
        var nodes = structuredData(document);
        var article = nodes.stream().filter(node -> typeMatches(node, "article") || typeMatches(node, "blogposting"))
                .findFirst().orElse(null);
        String openGraphType = meta(document, "meta[property=og:type]");
        boolean articleExpected = article != null || "article".equalsIgnoreCase(openGraphType);
        boolean product = "product".equalsIgnoreCase(openGraphType)
                || nodes.stream().anyMatch(node -> typeMatches(node, "product"));
        String title = firstUseful(meta(document, "meta[property=og:title]"),
                article == null ? null : article.path("headline").asString(""), document.title());
        String description = firstUseful(meta(document, "meta[property=og:description]"), meta(document, "meta[name=description]"),
                article == null ? null : article.path("description").asString(""));
        String author = firstUseful(meta(document, "meta[name=author]"), authorName(article));
        LocalDate date = parseDate(firstUseful(meta(document, "meta[property=article:published_time]"),
                article == null ? null : article.path("datePublished").asString("")));
        String cleanAuthor = author.isBlank() || author.contains("://") ? null : limit(author, 250);
        title = title.isBlank() ? null : limit(title, 500);
        description = description.isBlank() ? null : limit(description, 500);
        String kind = articleExpected ? "article" : product ? "product" : "web";
        // 只收到网页开头时仍保存可信元数据，正文及阅读辅助等待完整提取。
        if (page.partialReason() != null || (!articleExpected && product)) {
            if (page.partialReason() != null && title == null && description == null && cleanAuthor == null && date == null) {
                throw new RejectedPage(page.partialReason());
            }
            return new Article(title, null, kind, articleExpected ? cleanAuthor : null,
                    articleExpected ? date : null, List.of(), description, page.partialReason());
        }

        document.select("script,style,template,noscript,nav,aside,footer,form,[hidden],[aria-hidden=true],"
                + ".author-bio,.author-card,.post-card,.related-posts,[itemtype$=/Person]").remove();
        Element main = document.selectFirst("main,[role=main]");
        Element root = main == null ? document.body() : main;
        // 明确的正文标记优先。多个候选按有效段落规模择优，不能仅取第一个 article。
        Body body = strongestBody(root.select(BODY_REGIONS));
        if (body.text().isEmpty()) body = strongestBody(root.select("article"));
        // 已知文章可回退到 main。普通网页只有明确正文结构时才进入文章阅读模式。
        if (body.text().isEmpty() && articleExpected) body = bodyFrom(root);
        if (body.text().isEmpty()) {
            if (title == null && description == null && cleanAuthor == null && date == null) {
                throw new RejectedPage("no_text");
            }
            return new Article(title, null, kind, articleExpected ? cleanAuthor : null,
                    articleExpected ? date : null, List.of(), description, articleExpected ? "no_text" : null);
        }
        return new Article(title, body.text(), "article", cleanAuthor, date, body.headings(), description, null);
    }

    private static Body strongestBody(Iterable<Element> candidates) {
        Body strongest = new Body("", List.of());
        for (Element candidate : candidates) {
            Body body = bodyFrom(candidate);
            if (body.text().length() > strongest.text().length()) strongest = body;
            if (strongest.text().length() >= MAX_BODY - 1) break;
        }
        return strongest;
    }

    private static Body bodyFrom(Element main) {
        var body = new StringBuilder();
        var headings = new ArrayList<WebContentService.Heading>();
        int substantialParagraphs = 0;
        int longestParagraph = 0;
        for (Element block : main.select("h1,h2,h3,h4,h5,h6,p,li,blockquote,pre")) {
            // 嵌套段落由最内层块输出，避免在列表和引文中重复。
            if (!block.select("h1,h2,h3,h4,h5,h6,p,li,blockquote,pre").stream().allMatch(block::equals)) continue;
            String text = block.normalName().equals("pre") ? block.wholeText().strip() : block.text();
            if (text.isBlank()) continue;
            if (block.normalName().equals("p") && block.select("a").text().length() * 2 < text.length()) {
                // 汉字单位信息密度较高，段落门槛按文本权重计算。
                int weight = text.length() + 2 * (int) text.codePoints()
                        .filter(cp -> Character.UnicodeScript.of(cp) == Character.UnicodeScript.HAN).count();
                if (weight >= 40) substantialParagraphs++;
                longestParagraph = Math.max(longestParagraph, weight);
            }
            if (!body.isEmpty()) body.append("\n\n");
            // 记录纯文本中的起始位置，正文与目录使用同一份文本。
            String tag = block.normalName();
            if (tag.length() == 2 && tag.charAt(0) == 'h') {
                headings.add(new WebContentService.Heading(body.length(), tag.charAt(1) - '0'));
            }
            body.append(text);
            if (body.length() >= MAX_BODY) break;
        }
        // 作者简介、链接聚合和短推广文案不应进入可供阅读或后续分析的正文。
        if (substantialParagraphs < 2 && longestParagraph < 125) return new Body("", List.of());
        String text = limit(body.toString(), MAX_BODY);
        return new Body(text, headings.stream().filter(heading -> heading.offset() < text.length()).toList());
    }

    private static List<JsonNode> structuredData(Document doc) {
        List<JsonNode> out = new ArrayList<>();
        for (Element script : doc.select("script[type=application/ld+json]").stream().limit(24).toList()) {
            if (script.data().length() > 100_000) continue;
            try {
                JsonNode root = JSON.readTree(script.data());
                if (root.isArray()) root.forEach(out::add);
                else {
                    out.add(root);
                    root.path("@graph").forEach(out::add);
                }
            } catch (tools.jackson.core.JacksonException ignored) {
                // 可选元数据损坏时仍使用网页正文和其他来源字段。
            }
        }
        return out;
    }

    private static boolean typeMatches(JsonNode node, String suffix) {
        var type = node.path("@type");
        if (type.isArray()) {
            for (JsonNode entry : type) if (typeNameMatches(entry, suffix)) return true;
            return false;
        }
        return typeNameMatches(type, suffix);
    }

    private static boolean typeNameMatches(JsonNode node, String suffix) {
        return node.asString("").toLowerCase(java.util.Locale.ROOT).endsWith(suffix);
    }

    private static String authorName(JsonNode article) {
        if (article == null) return "";
        JsonNode author = article.path("author");
        if (author.isArray()) author = author.path(0);
        return author.isString() ? author.asString() : author.path("name").asString("");
    }

    private static String meta(Document doc, String selector) {
        Element item = doc.selectFirst(selector);
        return item == null ? "" : item.attr("content");
    }

    private static String firstUseful(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) return Parser.unescapeEntities(value, false).strip();
        }
        return "";
    }

    private static LocalDate parseDate(String value) {
        if (value.length() < 10) return null;
        try {
            return LocalDate.parse(value.substring(0, 10));
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }

    private static String limit(String value, int max) {
        if (value.length() <= max) return value;
        int end = Character.isHighSurrogate(value.charAt(max - 1)) ? max - 1 : max;
        return value.substring(0, end).stripTrailing();
    }

    private record Body(String text, List<WebContentService.Heading> headings) {}
    record Article(String title, String body, String kind, String author, LocalDate publishedOn,
                   List<WebContentService.Heading> headings, String description, String partialReason) {}
}
