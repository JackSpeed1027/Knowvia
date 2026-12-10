package com.knowvia.core.webcontent;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 部署保护额度和每空间测试分钟包分别配置，供应商凭据只交给视频工具。 */
@Component
class CloudVideoSettings {
    private final String workspace;
    private final String secret;
    private final int allowanceSeconds;
    private final int packSeconds;

    CloudVideoSettings(@Value("${knowvia.video.cloud.workspace:}") String workspace,
                       @Value("${knowvia.video.cloud.key:}") String secret,
                       @Value("${knowvia.video.cloud.allowance-seconds:0}") int allowanceSeconds,
                       @Value("${knowvia.video.cloud.test-pack-seconds:3600}") int packSeconds) {
        this.workspace = workspace.strip();
        this.secret = secret.strip();
        this.allowanceSeconds = allowanceSeconds;
        this.packSeconds = Math.max(0, packSeconds);
    }

    boolean enabled() {
        return allowanceSeconds > 0 && !secret.isBlank() && workspace.matches("[a-zA-Z0-9-]{1,64}");
    }

    int allowanceSeconds() { return allowanceSeconds; }
    int packSeconds() { return packSeconds; }
    String workspace() { return workspace; }
    String secret() { return secret; }
}
