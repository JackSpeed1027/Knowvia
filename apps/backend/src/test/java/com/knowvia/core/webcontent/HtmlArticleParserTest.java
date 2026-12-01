package com.knowvia.core.webcontent;

import java.net.URI;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class HtmlArticleParserTest {
    private final HtmlArticleParser parser = new HtmlArticleParser();

    @Test
    void readsExplicitBodyAfterAuthorCardAndOmitsMissingAuthor() throws Exception {
        // 使用自行构造的 DOM，复现作者卡片位于真正正文之前的布局。
        var item = parse("""
                <title>存储架构指南</title>
                <meta property="og:type" content="article">
                <meta property="article:published_time" content="2026-11-05T20:00:00Z">
                <main>
                  <article class="author-bio"><p>作者职位</p><p>介绍卡片</p></article>
                  <section class="post__content">
                    <p>第一段解释存储系统如何通过隔离锁竞争，让多个独立的写入请求同时进入执行队列。</p>
                    <h2>后续章节</h2>
                    <p>第二段说明工作进程在故障后怎样使用同一份版本记录恢复正在处理的请求。</p>
                  </section>
                </main>
                """);
        assertThat(item.kind()).isEqualTo("article");
        assertThat(item.title()).isEqualTo("存储架构指南");
        assertThat(item.body()).contains("第一段", "后续章节").doesNotContain("作者职位");
        assertThat(item.headings()).containsExactly(new WebContentService.Heading(item.body().indexOf("后续章节"), 2));
        assertThat(item.author()).isNull();
        assertThat(item.publishedOn()).hasToString("2026-11-05");
    }

    @Test
    void articleWithoutBodyDoesNotBecomeReady() {
        assertThatThrownBy(() -> parse("""
                <meta property="og:type" content="article">
                <main><article class="author-bio"><p>作者职位</p></article><p>很短的导语</p></main>
                """)).isInstanceOfSatisfying(WebPageFetcher.RejectedPage.class,
                error -> assertThat(error.code()).isEqualTo("no_text"));
    }

    @Test
    void structuredProductRemainsAUsefulBookmarkWithoutArticleMetadata() throws Exception {
        var item = parse("""
                <title>示例商品</title><meta name="author" content="站点运营者">
                <script type="application/ld+json">
                {"@context":"https://schema.org","@graph":[{"@type":["Thing","Product"],"name":"示例商品"}]}
                </script>
                <main><p>库存与商品介绍</p></main>
                """);
        assertThat(item.kind()).isEqualTo("product");
        assertThat(item.title()).isEqualTo("示例商品");
        assertThat(item.body()).isNull();
        assertThat(item.author()).isNull();
        assertThat(item.publishedOn()).isNull();
    }

    private HtmlArticleParser.Article parse(String html) throws Exception {
        return parser.parse(new WebPageFetcher.Page(URI.create("https://example.test/demo"),
                html.getBytes(StandardCharsets.UTF_8), "UTF-8"));
    }
}
