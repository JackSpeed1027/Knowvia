package com.knowvia.core.model;

import java.net.URI;
import java.util.Arrays;

/** 兼容协议的供应商预设。请求差异和错误分类在适配层终止。 */
enum ModelProvider {
    DEEPSEEK("DeepSeek", "https://api.deepseek.com/", "deepseek-flash", "max_tokens", true),
    OPENAI("OpenAI", "https://api.openai.com/v1/", "gpt-4.1-mini", "max_completion_tokens", true),
    QWEN("通义千问 · 中国站", "https://dashscope.aliyuncs.com/compatible-mode/v1/", "qwen-plus", "max_tokens", false),
    GEMINI("Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-4-hydrogen", "max_tokens", false),
    GROQ("Groq", "https://api.groq.com/openai/v1/", "llama-3.1-8b-instant", "max_completion_tokens", false),
    GATEWAY("部署端兼容网关", null, null, "max_tokens", false);

    final String label;
    final URI base;
    final String suggestedModel;
    final String tokenField;
    final boolean jsonMode;

    ModelProvider(String label, String base, String suggestedModel, String tokenField, boolean jsonMode) {
        this.label = label;
        this.base = base == null ? null : URI.create(base);
        this.suggestedModel = suggestedModel;
        this.tokenField = tokenField;
        this.jsonMode = jsonMode;
    }

    String id() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }

    static ModelProvider find(String id) throws ChatModel.Failure {
        return Arrays.stream(values()).filter(provider -> provider.id().equals(id)).findFirst()
                .orElseThrow(() -> new ChatModel.Failure("invalid_provider"));
    }
}
