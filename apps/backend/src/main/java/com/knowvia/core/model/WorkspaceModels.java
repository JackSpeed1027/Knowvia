package com.knowvia.core.model;

import java.net.URI;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** 工作空间凭据、默认模型及后台任务的统一选择边界。调用方先核验空间归属。 */
@Service
public class WorkspaceModels {
    private final WorkspaceModelRepository repository;
    private final ModelCredentialVault vault;
    private final OpenAiCompatibleChatModel transport;
    private final ChatModel defaultModel;
    private final URI base;
    private final String model;

    WorkspaceModels(WorkspaceModelRepository repository, ModelCredentialVault vault, OpenAiCompatibleChatModel transport, ChatModel defaultModel,
                    @Value("${knowvia.model.deepseek-base-url}") URI base, @Value("${knowvia.model.deepseek-model}") String model) {
        this.repository = repository;
        this.vault = vault;
        this.transport = transport;
        this.defaultModel = defaultModel;
        this.base = base;
        this.model = model;
    }

    public Settings settings(UUID workspace) {
        return new Settings(repository.encryptedKey(workspace) != null, defaultModel.configured(), model);
    }

    public Settings save(UUID workspace, String input) throws ChatModel.Failure {
        String key = input == null ? "" : input.strip();
        if (key.length() < 8 || key.length() > 256 || !key.matches("[A-Za-z0-9_-]+")) {
            throw new ChatModel.Failure("invalid_key");
        }
        // 主密钥丢失时不能为已有凭据库重新生成一把，以免把恢复问题掩盖成配置成功。
        byte[] encrypted = vault.encrypt(workspace, key, repository.isEmpty());
        repository.save(workspace, encrypted);
        return new Settings(true, defaultModel.configured(), model);
    }

    public void test(UUID workspace) throws ChatModel.Failure {
        byte[] encrypted = repository.encryptedKey(workspace);
        if (encrypted == null) throw new ChatModel.Failure("not_configured");
        transport.checkDeepSeek(base, model, vault.decrypt(workspace, encrypted));
    }

    public boolean configured(UUID workspace) {
        return repository.encryptedKey(workspace) != null || defaultModel.configured();
    }

    public ChatModel.Reply generate(UUID workspace, String instructions, String content) throws ChatModel.Failure {
        byte[] encrypted = repository.encryptedKey(workspace);
        if (encrypted == null) return defaultModel.generateJson(instructions, content);
        // 已配置个人密钥时，鉴权或解密失败应明确反馈，不改用部署端账号计费。
        return transport.generateDeepSeek(base, model, vault.decrypt(workspace, encrypted), instructions, content);
    }

    public record Settings(boolean configured, boolean defaultAvailable, String model) {}
}
