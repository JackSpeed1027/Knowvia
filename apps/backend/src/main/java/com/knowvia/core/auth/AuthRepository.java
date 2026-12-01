package com.knowvia.core.auth;

import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class AuthRepository {
    private final JdbcClient jdbc;

    AuthRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    boolean insertPendingAccount(UUID id, String email, String normalizedEmail, String passwordHash) {
        return jdbc.sql("""
                INSERT INTO app_user (id, email, normalized_email, password_hash)
                VALUES (:id, :email, :normalized, :password)
                ON CONFLICT (normalized_email) DO NOTHING
                """)
                .param("id", id)
                .param("email", email)
                .param("normalized", normalizedEmail)
                .param("password", passwordHash)
                .update() == 1;
    }

    Optional<Account> lockPendingAccount(String normalizedEmail) {
        return jdbc.sql("""
                SELECT id, email FROM app_user
                WHERE normalized_email = :email AND verified_at IS NULL FOR UPDATE
                """)
                .param("email", normalizedEmail)
                .query((rs, row) -> new Account(rs.getObject("id", UUID.class), rs.getString("email")))
                .optional();
    }

    boolean replaceVerificationToken(UUID userId, String tokenHash) {
        // 以数据库时间判断重发间隔。换发和作废旧链接在同一次写入中完成。
        return jdbc.sql("""
                INSERT INTO email_verification_token (user_id, token_hash, expires_at)
                VALUES (:id, :token, now() + interval '30 minutes')
                ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash,
                    expires_at = excluded.expires_at, issued_at = excluded.issued_at, used_at = NULL
                WHERE email_verification_token.issued_at <= now() - interval '1 minute'
                """)
                .param("id", userId)
                .param("token", tokenHash)
                .update() == 1;
    }

    Optional<UUID> lockPendingAccountForToken(String tokenHash) {
        return jdbc.sql("""
                SELECT id FROM app_user WHERE verified_at IS NULL AND id = (
                    SELECT user_id FROM email_verification_token WHERE token_hash = :hash
                ) FOR UPDATE
                """)
                .param("hash", tokenHash)
                .query(UUID.class)
                .optional();
    }

    boolean consumeVerificationToken(String tokenHash) {
        return jdbc.sql("""
                UPDATE email_verification_token SET used_at = now()
                WHERE token_hash = :hash AND used_at IS NULL AND expires_at > now()
                """)
                .param("hash", tokenHash)
                .update() == 1;
    }

    void markAccountVerified(UUID userId) {
        jdbc.sql("UPDATE app_user SET verified_at = now() WHERE id = :id")
                .param("id", userId)
                .update();
    }

    void insertPersonalWorkspace(UUID userId, String name) {
        jdbc.sql("INSERT INTO workspace (id, owner_user_id, name) VALUES (:id, :owner, :name)")
                .param("id", UUID.randomUUID())
                .param("owner", userId)
                .param("name", name)
                .update();
    }

    Optional<String> findVerifiedPasswordHash(String normalizedEmail) {
        return jdbc.sql("""
                SELECT password_hash FROM app_user
                WHERE normalized_email = :email AND verified_at IS NOT NULL
                """)
                .param("email", normalizedEmail)
                .query(String.class)
                .optional();
    }

    Account findVerifiedAccount(String normalizedEmail) {
        return jdbc.sql("""
                SELECT id, email FROM app_user
                WHERE normalized_email = :email AND verified_at IS NOT NULL
                """)
                .param("email", normalizedEmail)
                .query((rs, row) -> new Account(rs.getObject("id", UUID.class), rs.getString("email")))
                .single();
    }

    PersonalWorkspace findVerifiedAccountWorkspace(String normalizedEmail) {
        return jdbc.sql("""
                SELECT w.id, w.name FROM workspace w JOIN app_user u ON w.owner_user_id = u.id
                WHERE u.normalized_email = :email AND u.verified_at IS NOT NULL
                """)
                .param("email", normalizedEmail)
                .query((rs, row) -> new PersonalWorkspace(rs.getObject("id", UUID.class), rs.getString("name")))
                .single();
    }

    record Account(UUID id, String email) {}
    record PersonalWorkspace(UUID id, String name) {}
}
