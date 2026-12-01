package com.knowvia.core.webcontent;

import java.net.InetAddress;
import java.net.URI;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PublicWebFetcherTest {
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
