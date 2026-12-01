package com.knowvia.core.model;

import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ModelCredentialVaultTest {
    @TempDir Path directory;

    @Test
    void reopensTheSameLocalKeyAndRejectsCrossWorkspaceReplay() throws Exception {
        // 创建独立文件并模拟服务重启。所有密钥均为测试夹具。
        Path file = directory.resolve("vault.key");
        var space = UUID.randomUUID();
        var first = new ModelCredentialVault("", file.toString());
        byte[] encrypted = first.encrypt(space, "fixture-secret", true);
        var restarted = new ModelCredentialVault("", file.toString());
        assertThat(restarted.decrypt(space, encrypted)).isEqualTo("fixture-secret");
        assertThat(restarted.encrypt(space, "fixture-secret", false)).isNotEqualTo(encrypted);
        assertThatThrownBy(() -> restarted.decrypt(UUID.randomUUID(), encrypted)).isInstanceOf(ChatModel.Failure.class);
        assertThatThrownBy(() -> new ModelCredentialVault("", directory.resolve("missing.key").toString())
                .encrypt(space, "fixture-secret", false)).isInstanceOf(ChatModel.Failure.class);
    }
}
