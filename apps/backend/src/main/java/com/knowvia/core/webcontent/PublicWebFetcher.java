package com.knowvia.core.webcontent;

import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.zip.GZIPInputStream;
import java.util.zip.InflaterInputStream;
import javax.net.ssl.SSLException;

import jakarta.annotation.PreDestroy;
import org.apache.hc.client5.http.DnsResolver;
import org.apache.hc.client5.http.classic.methods.HttpGet;
import org.apache.hc.client5.http.config.ConnectionConfig;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.http.ContentType;
import org.apache.hc.core5.util.Timeout;
import org.springframework.stereotype.Component;

/** 每一跳独立验证并固定 DNS 地址，TLS 仍按原始主机名校验证书。 */
@Component
class PublicWebFetcher implements WebPageFetcher {
    private static final int MAX_BYTES = 1_048_576;
    private static final int MAX_REDIRECTS = 3;
    private final java.util.concurrent.ScheduledExecutorService deadlines =
            Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().factory());

    @Override
    public Page download(URI url) throws IOException {
        URI current = url;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            InetAddress[] addresses = resolve(current);
            var result = request(current, addresses);
            if (result.page() != null) return result.page();
            try {
                current = current.resolve(result.redirect());
            } catch (IllegalArgumentException invalid) {
                throw new RejectedPage("blocked_address");
            }
        }
        throw new RejectedPage("redirect_limit");
    }

    private static InetAddress[] resolve(URI target) throws IOException {
        String scheme = target.getScheme() == null ? "" : target.getScheme().toLowerCase(Locale.ROOT);
        String host = target.getHost();
        int port = target.getPort();
        if ((!scheme.equals("http") && !scheme.equals("https")) || host == null || target.getRawUserInfo() != null
                || (port != -1 && port != (scheme.equals("https") ? 443 : 80))) {
            throw new RejectedPage("blocked_address");
        }

        // 任一解析结果属非公网就整跳拒绝，连接器不得自行二次解析。
        InetAddress[] addresses = InetAddress.getAllByName(host);
        if (addresses.length == 0 || Arrays.stream(addresses).anyMatch(address -> !isPublic(address))) {
            throw new RejectedPage("blocked_address");
        }
        return addresses;
    }

    static boolean isPublic(InetAddress address) {
        byte[] bytes = address.getAddress();
        int first = Byte.toUnsignedInt(bytes[0]);
        int second = Byte.toUnsignedInt(bytes[1]);
        int third = Byte.toUnsignedInt(bytes[2]);
        if (bytes.length == 4) {
            return first != 0 && first != 10 && first != 127 && first < 224
                    && !(first == 100 && second >= 64 && second <= 127)
                    && !(first == 169 && second == 254)
                    && !(first == 172 && second >= 16 && second <= 31)
                    && !(first == 192 && (second == 168 || (second == 0 && (third == 0 || third == 2))
                            || (second == 88 && third == 99)))
                    && !(first == 198 && (second == 18 || second == 19 || (second == 51 && third == 100)))
                    && !(first == 203 && second == 0 && third == 113);
        }
        // 仅允许常规 IPv6 全局单播范围，排除转换、协议专用和示例前缀。
        return (first & 0xe0) == 0x20
                && !(first == 0x20 && (second == 2 || (second == 1 && (third < 2
                    || (third == 0x0d && Byte.toUnsignedInt(bytes[3]) == 0xb8)))))
                && !(first == 0x3f && second == 0xff);
    }

    private Response request(URI url, InetAddress[] addresses) throws IOException {
        var connection = PoolingHttpClientConnectionManagerBuilder.create()
                .setDnsResolver(new PinnedDns(url.getHost(), addresses))
                .setDefaultConnectionConfig(ConnectionConfig.custom()
                        .setConnectTimeout(Timeout.ofSeconds(5)).setSocketTimeout(Timeout.ofSeconds(5)).build())
                .build();
        try (var client = HttpClients.custom().setConnectionManager(connection)
                .disableRedirectHandling().disableCookieManagement().disableAutomaticRetries().disableContentCompression()
                .setDefaultRequestConfig(RequestConfig.custom().setResponseTimeout(Timeout.ofSeconds(5)).build())
                .setUserAgent("KnowviaWebReader/1.0").build()) {
            var request = new HttpGet(url);
            request.setHeader("Accept", "text/html, application/xhtml+xml");
            request.setHeader("Accept-Encoding", "gzip, deflate");
            // 取消请求也限制持续发送少量字节的响应。
            var deadline = deadlines.schedule(() -> { request.cancel(); }, 8, TimeUnit.SECONDS);
            Page received = null;
            try (var response = client.executeOpen(null, request, null)) {
                int status = response.getCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    var location = response.getFirstHeader("Location");
                    if (location == null || location.getValue().isBlank()) throw new RejectedPage("redirect_limit");
                    return new Response(null, location.getValue());
                }
                if (status < 200 || status >= 300) throw new RejectedPage("http_status_" + status);
                var entity = response.getEntity();
                if (entity == null || entity.getContentType() == null) throw new RejectedPage("unsupported_type");
                ContentType type;
                try {
                    type = ContentType.parse(entity.getContentType());
                } catch (RuntimeException invalidType) {
                    throw new RejectedPage("unsupported_type");
                }
                if (type == null || (!type.getMimeType().equals("text/html")
                        && !type.getMimeType().equals("application/xhtml+xml"))) {
                    throw new RejectedPage("unsupported_type");
                }
                String encoding = entity.getContentEncoding();
                String compression = encoding == null ? "identity" : encoding.strip().toLowerCase(Locale.ROOT);
                if (!compression.equals("identity") && !compression.equals("gzip") && !compression.equals("deflate")) {
                    throw new RejectedPage("unsupported_type");
                }
                String charset = type.getCharset() == null ? null : type.getCharset().name();
                try (var stream = decode(entity.getContent(), compression)) {
                    received = readHtml(url, stream, charset);
                    // 达到解压后的上限时不继续下载剩余内容。
                    if (received.partialReason() != null) request.cancel();
                    return new Response(received, null);
                }
            } catch (IOException failure) {
                if (received != null) return new Response(received, null);
                if (request.isCancelled() && !(failure instanceof RejectedPage)) throw new RejectedPage("fetch_timeout");
                throw failure;
            } finally {
                deadline.cancel(false);
            }
        }
    }

    private static InputStream decode(InputStream stream, String compression) throws IOException {
        return switch (compression) {
            case "gzip" -> new GZIPInputStream(stream);
            case "deflate" -> new InflaterInputStream(stream);
            default -> stream;
        };
    }

    /** 即使流被中断或超过上限，保留已读前缀供解析器判断元数据。 */
    static Page readHtml(URI url, InputStream stream, String charset) throws IOException {
        var output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        try {
            while (output.size() < MAX_BYTES) {
                int count = stream.read(buffer, 0, Math.min(buffer.length, MAX_BYTES - output.size()));
                if (count == -1) return new Page(url, output.toByteArray(), charset);
                output.write(buffer, 0, count);
            }
            return new Page(url, output.toByteArray(), charset, stream.read() == -1 ? null : "too_large");
        } catch (IOException interrupted) {
            if (output.size() == 0) throw interrupted;
            return new Page(url, output.toByteArray(), charset, failureCode(interrupted));
        }
    }

    static String failureCode(IOException failure) {
        if (failure instanceof UnknownHostException) return "dns_failed";
        if (failure instanceof SocketTimeoutException) return "fetch_timeout";
        if (failure instanceof SSLException) return "tls_failed";
        if (failure instanceof ConnectException) return "connect_failed";
        if (failure instanceof java.util.zip.ZipException) return "invalid_encoding";
        return "response_interrupted";
    }

    @PreDestroy
    void close() {
        deadlines.shutdownNow();
    }

    private record Response(Page page, String redirect) {}

    private record PinnedDns(String host, InetAddress[] addresses) implements DnsResolver {
        @Override
        public InetAddress[] resolve(String name) throws UnknownHostException {
            if (!sameHost(name)) throw new UnknownHostException(name);
            return addresses.clone();
        }

        @Override
        public String resolveCanonicalHostname(String name) throws UnknownHostException {
            if (!sameHost(name)) throw new UnknownHostException(name);
            return host;
        }

        private boolean sameHost(String name) {
            return name.replace("[", "").replace("]", "").equalsIgnoreCase(host.replace("[", "").replace("]", ""));
        }
    }
}
