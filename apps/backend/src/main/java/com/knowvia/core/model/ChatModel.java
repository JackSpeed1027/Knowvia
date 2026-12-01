package com.knowvia.core.model;

/** 文本模型调用边界。业务层自行定义输出结构和校验规则。 */
public interface ChatModel {
    boolean configured();

    Reply generateJson(String instructions, String content) throws Failure;

    record Reply(String text, String model) {}

    final class Failure extends Exception {
        private final String code;

        public Failure(String code) {
            super(code);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }
}
