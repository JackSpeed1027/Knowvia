package com.knowvia.core.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AuthService implements UserDetailsService {
    private final AuthRepository repository;
    private final PasswordEncoder passwords;
    private final SecureRandom random = new SecureRandom();

    AuthService(AuthRepository repository, PasswordEncoder passwords) {
        this.repository = repository;
        this.passwords = passwords;
    }

    @Transactional
    public VerificationMail register(String email, String normalizedEmail, String password) {
        UUID userId = UUID.randomUUID();
        // 重复注册不会改写待验证账户的密码。需要再次发送时走重发流程。
        if (!repository.insertPendingAccount(userId, email, normalizedEmail, passwords.encode(password))) {
            return null;
        }
        return issueVerificationMail(userId, email);
    }

    @Transactional
    public VerificationMail resend(String normalizedEmail) {
        return repository.lockPendingAccount(normalizedEmail)
                .map(account -> issueVerificationMail(account.id(), account.email()))
                .orElse(null);
    }

    private VerificationMail issueVerificationMail(UUID userId, String email) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        // 原始令牌只交给邮件发送环节，数据库中只保留摘要。
        return repository.replaceVerificationToken(userId, digest(token))
                ? new VerificationMail(email, token) : null;
    }

    @Transactional
    public boolean verify(String token) {
        String tokenHash = digest(token);
        // 与重发流程保持相同的加锁顺序。拿到账户锁后复查令牌，避免消耗刚被换发的链接。
        var owner = repository.lockPendingAccountForToken(tokenHash);
        if (owner.isEmpty() || !repository.consumeVerificationToken(tokenHash)) {
            return false;
        }
        // 消耗令牌、标记验证和创建空间同属一个事务。任一步失败都会回滚。
        UUID userId = owner.get();
        repository.markAccountVerified(userId);
        repository.insertPersonalWorkspace(userId, "我的工作空间");
        return true;
    }

    @Override
    public UserDetails loadUserByUsername(String normalizedEmail) {
        String passwordHash = repository.findVerifiedPasswordHash(normalizedEmail)
                .orElseThrow(() -> new UsernameNotFoundException("Account unavailable"));
        return User.withUsername(normalizedEmail)
                .password(passwordHash)
                .roles("USER")
                .build();
    }

    AuthRepository.Account currentUser(String normalizedEmail) {
        return repository.findVerifiedAccount(normalizedEmail);
    }

    AuthRepository.PersonalWorkspace currentWorkspace(String normalizedEmail) {
        return repository.findVerifiedAccountWorkspace(normalizedEmail);
    }

    static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    record VerificationMail(String email, String token) {}
}
