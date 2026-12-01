package com.knowvia.core.auth;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** 仅从已登录身份解析私有空间。响应只提供状态，密钥没有读回接口。 */
@RestController
@RequestMapping("/api/v1/me/workspace/model")
class WorkspaceModelController {
    private final AuthService accounts;
    private final WorkspaceModels models;

    WorkspaceModelController(AuthService accounts, WorkspaceModels models) {
        this.accounts = accounts;
        this.models = models;
    }

    @GetMapping
    ResponseEntity<WorkspaceModels.Settings> settings(Authentication authentication) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(models.settings(accounts.currentWorkspace(authentication.getName()).id()));
    }

    @PostMapping
    ResponseEntity<WorkspaceModels.Settings> save(Authentication authentication, @RequestBody SaveCredential request) {
        var workspace = accounts.currentWorkspace(authentication.getName()).id();
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(models.save(workspace, request.provider(), request.model(), request.apiKey()));
        } catch (ChatModel.Failure failure) {
            throw new ResponseStatusException(failure.code().startsWith("invalid_") ? HttpStatus.BAD_REQUEST : HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    @PostMapping("/test")
    ResponseEntity<ConnectionTest> test(Authentication authentication, @RequestParam(required = false) String provider) {
        var workspace = accounts.currentWorkspace(authentication.getName()).id();
        ConnectionTest result;
        try {
            models.test(workspace, provider);
            result = new ConnectionTest(true, null, null, null);
        } catch (ChatModel.Failure failure) {
            result = new ConnectionTest(false, failure.code(), failure.httpStatus(), failure.retryAfterSeconds());
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    record SaveCredential(String provider, String model, String apiKey) {
        @Override
        public String toString() {
            return "SaveCredential[受保护]";
        }
    }
    record ConnectionTest(boolean connected, String errorCode, Integer httpStatus, Integer retryAfterSeconds) {}
}
