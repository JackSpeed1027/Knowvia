package com.knowvia.core.model;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 工作空间凭据、默认模型及后台任务的统一选择边界。调用方先核验空间归属。 */
@Service
public class WorkspaceModels {
    private final WorkspaceModelRepository repository;
    private final ModelCredentialVault vault;
    private final OpenAiCompatibleChatModel transport;
    private final ChatModel defaultModel;
    private final URI deepSeekBase;
    private final URI openAiBase;
    private final String deepSeekModel;
    private final String deploymentModel;

    WorkspaceModels(WorkspaceModelRepository repository, ModelCredentialVault vault, OpenAiCompatibleChatModel transport, ChatModel defaultModel,
                    @Value("${knowvia.model.deepseek-base-url}") URI base, @Value("${knowvia.model.deepseek-model}") String model,
                    @Value("${knowvia.model.openai-base-url}") URI openAiBase,
                    @Value("${knowvia.model.name}") String deploymentModel) {
        this.repository = repository;
        this.vault = vault;
        this.transport = transport;
        this.defaultModel = defaultModel;
        this.deepSeekBase = URI.create(base.toString().replaceAll("/+$", "") + "/");
        this.openAiBase = URI.create(openAiBase.toString().replaceAll("/+$", "") + "/");
        this.deepSeekModel = model;
        this.deploymentModel = deploymentModel;
    }

    public Settings settings(UUID workspace) {
        var stored = repository.profiles(workspace);
        var providers = Arrays.stream(ModelProvider.values()).filter(provider -> provider.base != null)
                .map(provider -> {
                    var profile = stored.get(provider.id());
                    return new ProviderSettings(provider.id(), provider.label,
                            profileModel(provider, profile), profile != null, profile != null && profile.active(),
                            provider == ModelProvider.QWEN);
                }).toList();
        var active = providers.stream().filter(ProviderSettings::active).findFirst().orElse(null);
        return new Settings(active != null, defaultModel.configured(), active == null ? deepSeekModel : active.model(), providers);
    }

    /** 配置更新与设为默认一起提交，另一工作空间不能成为此空间默认。 */
    @Transactional(rollbackFor = ChatModel.Failure.class)
    public Settings save(UUID workspace, String providerId, String requestedModel, String input) throws ChatModel.Failure {
        var provider = preset(providerId);
        String model = requestedModel == null ? profileModel(provider, repository.profiles(workspace).get(provider.id())) : requestedModel.strip();
        if (!model.matches("[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}")) throw new ChatModel.Failure("invalid_model");
        String key = input == null ? "" : input.strip();
        if (key.isEmpty()) {
            if (!repository.updateModel(workspace, provider.id(), model)) throw new ChatModel.Failure("invalid_key");
        } else {
            if (key.length() < 8 || key.length() > 256 || !key.chars().allMatch(character -> character >= 33 && character <= 126)) {
                throw new ChatModel.Failure("invalid_key");
            }
            // 主密钥文件丢失时拒绝静默生成，以免其他已保存凭据变得不可恢复。
            byte[] encrypted = vault.encrypt(workspace, provider, key, repository.isEmpty());
            repository.save(workspace, provider.id(), model, encrypted);
        }
        repository.select(workspace, provider.id());
        return settings(workspace);
    }

    public void test(UUID workspace, String providerId) throws ChatModel.Failure {
        var provider = preset(providerId);
        byte[] encrypted = repository.encryptedKey(workspace, provider.id());
        if (encrypted == null) throw new ChatModel.Failure("not_configured");
        String model = profileModel(provider, repository.profiles(workspace).get(provider.id()));
        transport.check(provider, base(provider), model, vault.decrypt(workspace, provider, encrypted));
    }

    public Choice choice(UUID workspace) {
        var settings = settings(workspace);
        return settings.providers().stream().filter(ProviderSettings::active)
                .map(entry -> new Choice(entry.id(), entry.model())).findFirst()
                .orElseGet(() -> defaultModel.configured() ? new Choice("deployment", deploymentModel) : null);
    }

    public ChatModel.Reply generate(UUID workspace, Choice choice, String instructions, String content) throws ChatModel.Failure {
        if (choice == null) throw new ChatModel.Failure("not_configured");
        if ("deployment".equals(choice.provider())) return defaultModel.generateJson(instructions, content);
        var provider = preset(choice.provider());
        byte[] encrypted = repository.encryptedKey(workspace, provider.id());
        if (encrypted == null) throw new ChatModel.Failure("not_configured");
        // 已配置个人密钥时，鉴权或解密失败应明确反馈，不改用部署端账号计费。
        return transport.generate(provider, base(provider), choice.model(), vault.decrypt(workspace, provider, encrypted), instructions, content);
    }

    /** 视觉内测仅使用已配置的 OpenAI 视觉模型，文本模型可以保持为当前默认。 */
    public String videoVisionModel(UUID workspace) {
        var profile = repository.profiles(workspace).get(ModelProvider.OPENAI.id());
        if (profile == null) return null;
        String model = profileModel(ModelProvider.OPENAI, profile);
        return model.matches("gpt-(?:4o(?:-mini)?|4\\.1(?:-mini|-nano)?|5\\.2)(?:-\\d{4}-\\d{2}-\\d{2})?") ? model : null;
    }

    public ChatModel.Reply analyzeVideoFrames(UUID workspace, String requestedModel, String instructions,
                                              List<Map<String, Object>> content) throws ChatModel.Failure {
        if (!requestedModel.equals(videoVisionModel(workspace))) throw new ChatModel.Failure("not_configured");
        var provider = ModelProvider.OPENAI;
        byte[] encrypted = repository.encryptedKey(workspace, provider.id());
        if (encrypted == null) throw new ChatModel.Failure("not_configured");
        return transport.generateVision(openAiBase, requestedModel, vault.decrypt(workspace, provider, encrypted),
                instructions, content);
    }

    private ModelProvider preset(String id) throws ChatModel.Failure {
        var provider = ModelProvider.find(id == null ? "deepseek" : id);
        if (provider.base == null) throw new ChatModel.Failure("invalid_provider");
        return provider;
    }

    private URI base(ModelProvider provider) {
        return switch (provider) {
            case DEEPSEEK -> deepSeekBase;
            case OPENAI -> openAiBase;
            default -> provider.base;
        };
    }

    private String profileModel(ModelProvider provider, WorkspaceModelRepository.Profile profile) {
        if (profile != null && profile.model() != null) return profile.model();
        return provider == ModelProvider.DEEPSEEK ? deepSeekModel : provider.suggestedModel;
    }

    public record Choice(String provider, String model) {}
    public record ProviderSettings(String id, String label, String model, boolean configured, boolean active, boolean testMayBill) {}
    public record Settings(boolean configured, boolean defaultAvailable, String model, List<ProviderSettings> providers) {}
}
