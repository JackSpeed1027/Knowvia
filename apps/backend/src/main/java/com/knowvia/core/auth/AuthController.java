package com.knowvia.core.auth;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class AuthController {
    private final AuthService accounts;
    private final VerificationMailSender mail;
    private final AuthRateLimit limits;
    private final AuthenticationManager authentication;
    private final HttpSessionSecurityContextRepository contexts;
    private final HttpSessionCsrfTokenRepository csrfTokens;

    AuthController(AuthService accounts, VerificationMailSender mail, AuthRateLimit limits,
                   AuthenticationManager authentication, HttpSessionSecurityContextRepository contexts,
                   HttpSessionCsrfTokenRepository csrfTokens) {
        this.accounts = accounts;
        this.mail = mail;
        this.limits = limits;
        this.authentication = authentication;
        this.contexts = contexts;
        this.csrfTokens = csrfTokens;
    }

    @GetMapping("/api/v1/auth/csrf")
    ResponseEntity<CsrfResponse> csrf(CsrfToken token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new CsrfResponse(token.getHeaderName(), token.getToken()));
    }

    @PostMapping("/api/v1/auth/register")
    ResponseEntity<Void> register(@RequestBody Credentials input, HttpServletRequest request) {
        limits.check("mail", request.getRemoteAddr(), 20);
        String email = validEmail(input.email());
        validPassword(input.password(), 12);
        mail.send(accounts.register(email, email.toLowerCase(Locale.ROOT), input.password()));
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/api/v1/auth/verification/resend")
    ResponseEntity<Void> resend(@RequestBody Email input, HttpServletRequest request) {
        limits.check("mail", request.getRemoteAddr(), 20);
        mail.send(accounts.resend(validEmail(input.email()).toLowerCase(Locale.ROOT)));
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/api/v1/auth/verify-email")
    ResponseEntity<Void> verify(@RequestBody Verification input, HttpServletRequest request) {
        limits.check("verify", request.getRemoteAddr(), 30);
        if (!validToken(input.token()) || !accounts.verify(input.token())) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping(value = "/verify-email", produces = "text/html;charset=UTF-8")
    ResponseEntity<String> verifyPage(@RequestParam(defaultValue = "") String token, CsrfToken csrf) {
        if (!validToken(token)) return html(HttpStatus.BAD_REQUEST, "<p>验证链接无效，请重新申请验证邮件。</p>");
        return html(HttpStatus.OK, """
                <form method="post" action="/verify-email">
                  <input type="hidden" name="token" value="%s">
                  <input type="hidden" name="%s" value="%s">
                  <button type="submit">确认验证邮箱</button>
                </form>
                """.formatted(token, csrf.getParameterName(), csrf.getToken()));
    }

    @PostMapping(value = "/verify-email", produces = "text/html;charset=UTF-8")
    ResponseEntity<String> confirm(@RequestParam String token, HttpServletRequest request) {
        limits.check("verify", request.getRemoteAddr(), 30);
        if (!validToken(token) || !accounts.verify(token)) {
            return html(HttpStatus.BAD_REQUEST, "<p>此链接无效、已过期或已使用。如仍需验证，请重新申请邮件。</p>");
        }
        return html(HttpStatus.OK, "<p>邮箱已验证，私人工作空间已就绪。请使用注册时的邮箱和密码登录。</p>");
    }

    @PostMapping("/api/v1/auth/login")
    ResponseEntity<Void> login(@RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
        limits.check("login", request.getRemoteAddr(), 30);
        String email = validEmail(input.email()).toLowerCase(Locale.ROOT);
        validPassword(input.password(), 1);
        Authentication authenticated;
        try {
            authenticated = authentication.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(email, input.password()));
        } catch (BadCredentialsException failure) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        // 登录是权限边界。换掉匿名会话 ID，并让客户端重新获取 CSRF 令牌。
        request.getSession();
        request.changeSessionId();
        csrfTokens.saveToken(null, request, response);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authenticated);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/v1/auth/me")
    ResponseEntity<AuthRepository.Account> me(Authentication authentication) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(accounts.currentUser(authentication.getName()));
    }

    @GetMapping("/api/v1/me/workspace")
    ResponseEntity<AuthRepository.PersonalWorkspace> workspace(Authentication authentication) {
        // 身份来自服务端会话，调用方不能通过传入空间 ID 改变查询范围。
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(accounts.currentWorkspace(authentication.getName()));
    }

    private static ResponseEntity<String> html(HttpStatus status, String content) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer")
                .header("Content-Security-Policy", "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
                .body("""
                        <!doctype html><html lang="zh-CN"><meta charset="utf-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1">
                        <title>Knowvia 邮箱验证</title>
                        <main><h1>Knowvia 邮箱验证</h1>%s</main></html>
                        """.formatted(content));
    }

    private static String validEmail(String value) {
        String email = value == null ? "" : value.strip();
        if (email.length() <= 254 && email.contains("@") && email.chars().noneMatch(Character::isWhitespace)) {
            try {
                var parsed = new InternetAddress(email, true);
                parsed.validate();
                if (!parsed.isGroup() && email.equals(parsed.getAddress())) return email;
            } catch (AddressException ignored) {
                // 各类非法地址对外返回同一校验错误。
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email");
    }

    private static void validPassword(String value, int minLength) {
        if (value == null || value.codePointCount(0, value.length()) < minLength
                || value.getBytes(StandardCharsets.UTF_8).length > 72 || value.indexOf(0) >= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid password length");
        }
    }

    private static boolean validToken(String token) {
        return token != null && token.matches("[A-Za-z0-9_-]{43}");
    }

    record Credentials(String email, String password) {}
    record Email(String email) {}
    record Verification(String token) {}
    record CsrfResponse(String headerName, String token) {}
}
