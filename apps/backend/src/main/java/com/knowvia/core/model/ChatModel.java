package com.knowvia.core.model;

/** 文本模型调用边界。业务层自行定义输出结构和校验规则。 */
public interface ChatModel {
    boolean configured();

    Reply generateJson(String instructions, String content) throws Failure;

    record Reply(String text, String model) {}

    final class Failure extends Exception {
        private final String code;
        private final Integer httpStatus;
        private final Integer retryAfterSeconds;

        public Failure(String code) {
            this(code, null, null);
        }

        public Failure(String code, Integer httpStatus, Integer retryAfterSeconds) {
            super(code);
            this.code = code;
            this.httpStatus = httpStatus;
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public String code() {
            return code;
        }

        public Integer httpStatus() { return httpStatus; }
        public Integer retryAfterSeconds() { return retryAfterSeconds; }
    }
}
