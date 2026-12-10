package com.knowvia.core.webcontent;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 测试额度和供应商凭据由部署方控制，只把可用状态公开给资料详情。 */
@Component
class CloudVideoSettings {
    private final String workspace;
    private final String secret;
    private final int allowanceSeconds;

    CloudVideoSettings(@Value("${knowvia.video.cloud.workspace:}") String workspace,
                       @Value("${knowvia.video.cloud.key:}") String secret,
                       @Value("${knowvia.video.cloud.allowance-seconds:0}") int allowanceSeconds) {
        this.workspace = workspace.strip();
        this.secret = secret.strip();
        this.allowanceSeconds = allowanceSeconds;
    }

    boolean enabled() {
        return allowanceSeconds > 0 && !secret.isBlank() && workspace.matches("[a-zA-Z0-9-]{1,64}");
    }

    int allowanceSeconds() { return allowanceSeconds; }
    String workspace() { return workspace; }
    String secret() { return secret; }
}
