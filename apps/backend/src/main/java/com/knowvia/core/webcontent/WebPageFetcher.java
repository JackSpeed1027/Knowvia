package com.knowvia.core.webcontent;

import java.io.IOException;
import java.net.URI;

/** 下载器边界。网页解析只接收经过校验的地址和受限字节。 */
public interface WebPageFetcher {
    Page download(URI url) throws IOException;

    record Page(URI source, byte[] bytes, String charset) {}

    final class RejectedPage extends IOException {
        private final String code;
        private final boolean retryable;

        public RejectedPage(String code, boolean retryable) {
            super(code);
            this.code = code;
            this.retryable = retryable;
        }

        public String code() { return code; }
        public boolean retryable() { return retryable; }
    }
}
