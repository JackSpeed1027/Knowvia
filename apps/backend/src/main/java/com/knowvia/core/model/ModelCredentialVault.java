package com.knowvia.core.model;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 用独立的服务端主密钥加密 API 密钥。加密上下文绑定空间，数据库里的密文不能跨空间复用。 */
@Component
class ModelCredentialVault {
    private static final int NONCE_BYTES = 12;
    private final SecureRandom random = new SecureRandom();
    private final String configuredKey;
    private final Path localFile;

    ModelCredentialVault(@Value("${knowvia.model.vault-master-key}") String configuredKey,
                         @Value("${knowvia.model.vault-key-file}") String localFile) {
        this.configuredKey = configuredKey.strip();
        this.localFile = localFile.isBlank() ? null : Path.of(localFile).toAbsolutePath();
    }

    byte[] encrypt(UUID workspace, String apiKey, boolean initialize) throws ChatModel.Failure {
        return encrypt(workspace, ModelProvider.DEEPSEEK, apiKey, initialize);
    }

    byte[] encrypt(UUID workspace, ModelProvider provider, String apiKey, boolean initialize) throws ChatModel.Failure {
        byte[] nonce = random.generateSeed(NONCE_BYTES);
        byte[] encrypted = crypt(Cipher.ENCRYPT_MODE, workspace, provider, nonce, apiKey.getBytes(StandardCharsets.UTF_8), initialize);
        return ByteBuffer.allocate(nonce.length + encrypted.length).put(nonce).put(encrypted).array();
    }

    String decrypt(UUID workspace, byte[] envelope) throws ChatModel.Failure {
        return decrypt(workspace, ModelProvider.DEEPSEEK, envelope);
    }

    String decrypt(UUID workspace, ModelProvider provider, byte[] envelope) throws ChatModel.Failure {
        if (envelope.length <= NONCE_BYTES + 16) throw unavailable();
        var bytes = ByteBuffer.wrap(envelope);
        byte[] nonce = new byte[NONCE_BYTES];
        bytes.get(nonce);
        byte[] ciphertext = new byte[bytes.remaining()];
        bytes.get(ciphertext);
        return new String(crypt(Cipher.DECRYPT_MODE, workspace, provider, nonce, ciphertext, false), StandardCharsets.UTF_8);
    }

    private byte[] crypt(int mode, UUID workspace, ModelProvider provider, byte[] nonce, byte[] value, boolean initialize)
            throws ChatModel.Failure {
        try {
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, new SecretKeySpec(masterKey(initialize), "AES"), new GCMParameterSpec(128, nonce));
            // DeepSeek 的标识与旧版完全相同，升级时原有密文可直接解密。
            cipher.updateAAD(("knowvia:" + provider.id() + ":v1:" + workspace).getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(value);
        } catch (GeneralSecurityException | IOException | IllegalArgumentException | SecurityException | UnsupportedOperationException error) {
            throw unavailable();
        }
    }

    private byte[] masterKey(boolean initialize) throws IOException, ChatModel.Failure {
        String encoded = configuredKey;
        if (encoded.isEmpty() && localFile != null) {
            if (initialize && Files.notExists(localFile)) createLocalKey();
            try (var input = Files.newInputStream(localFile)) {
                encoded = new String(input.readNBytes(128), StandardCharsets.US_ASCII).strip();
            }
        }
        byte[] key = Base64.getDecoder().decode(encoded);
        if (key.length != 32) throw unavailable();
        return key;
    }

    private void createLocalKey() throws IOException {
        Files.createDirectories(localFile.getParent());
        Path temporary = Files.createTempFile(localFile.getParent(), "model-vault-", ".tmp");
        try {
            Files.writeString(temporary, Base64.getEncoder().encodeToString(random.generateSeed(32)), StandardCharsets.US_ASCII);
            // 同目录硬链接原子发布完整文件。并发启动时复用现有密钥，不覆盖。
            try {
                Files.createLink(localFile, temporary);
            } catch (FileAlreadyExistsException concurrentlyCreated) {
                // 另一个实例已完成初始化。
            }
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    private static ChatModel.Failure unavailable() {
        return new ChatModel.Failure("credential_unavailable");
    }
}
