package com.knowvia.core.webcontent;

import java.io.IOException;
import java.net.URI;

/** 下载器边界。网页解析只接收经过校验的地址和受限字节。 */
public interface WebPageFetcher {
    Page download(URI url) throws IOException;

    /** 部分响应仅能用于元数据，不能当成完整正文。 */
    record Page(URI source, byte[] bytes, String charset, String partialReason) {
        public Page(URI source, byte[] bytes, String charset) {
            this(source, bytes, charset, null);
        }
    }

    final class RejectedPage extends IOException {
        private final String code;

        public RejectedPage(String code) {
            super(code);
            this.code = code;
        }

        public String code() { return code; }
    }
}
