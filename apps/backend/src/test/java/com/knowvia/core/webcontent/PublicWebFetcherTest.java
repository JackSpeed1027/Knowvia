package com.knowvia.core.webcontent;

import java.net.InetAddress;
import java.net.URI;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.io.InputStream;
import java.io.ByteArrayInputStream;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PublicWebFetcherTest {
    @Test
    void keepsBoundedHtmlPrefixAcrossNetworkFailure() throws Exception {
        // 不放宽本地地址保护：用内存流复现大页面和收到网页头后截断。
        var url = URI.create("https://example.test");
        byte[] payload = new byte[1_048_577];
        byte[] title = "<title>Example</title>".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        System.arraycopy(title, 0, payload, 0, title.length);
        var capped = PublicWebFetcher.readHtml(url, new ByteArrayInputStream(payload), "UTF-8");
        assertThat(capped.bytes()).hasSize(1_048_576);
        assertThat(capped.partialReason()).isEqualTo("too_large");
        var cutOff = new InputStream() {
            int offset;

            @Override
            public int read() throws SocketTimeoutException {
                if (offset == title.length) throw new SocketTimeoutException();
                return Byte.toUnsignedInt(title[offset++]);
            }
        };
        var timedOut = PublicWebFetcher.readHtml(url, cutOff, "UTF-8");
        assertThat(timedOut.bytes()).containsExactly(title);
        assertThat(timedOut.partialReason()).isEqualTo("fetch_timeout");
        assertThat(PublicWebFetcher.failureCode(new UnknownHostException())).isEqualTo("dns_failed");
    }
    @Test
    void permitsPublicAddressesAndRejectsSpecialRanges() throws Exception {
        // 地址分类不发起网络连接，覆盖 IPv4、IPv6 和映射地址。
        for (String address : new String[]{"127.0.0.1", "10.0.0.1", "169.254.169.254", "100.64.0.1",
                "192.0.2.1", "198.19.0.1", "::1", "fd00::1", "2001:db8::1", "::ffff:127.0.0.1"}) {
            assertThat(PublicWebFetcher.isPublic(InetAddress.getByName(address))).as(address).isFalse();
        }
        assertThat(PublicWebFetcher.isPublic(InetAddress.getByName("8.8.8.8"))).isTrue();
        assertThat(PublicWebFetcher.isPublic(InetAddress.getByName("2606:4700::1111"))).isTrue();
    }

    @Test
    void rejectsUnsafeDestinationsBeforeConnecting() {
        var fetcher = new PublicWebFetcher();
        try {
            for (String url : new String[]{"http://127.0.0.1/", "http://[::1]/", "https://example.test:8443/",
                    "https://user@example.test/", "file:///sample"}) {
                assertThatThrownBy(() -> fetcher.download(URI.create(url)))
                        .isInstanceOfSatisfying(WebPageFetcher.RejectedPage.class,
                                rejection -> assertThat(rejection.code()).isEqualTo("blocked_address"));
            }
        } finally {
            fetcher.close();
        }
    }
}
