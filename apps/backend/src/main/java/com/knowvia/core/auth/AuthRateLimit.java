package com.knowvia.core.auth;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class AuthRateLimit {
    private final JdbcClient jdbc;

    AuthRateLimit(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void check(String action, String address, int limit) {
        // 将判限和递增放在同一条 SQL，避免并发请求都读到同一个剩余额度。
        boolean allowed = jdbc.sql("""
                INSERT INTO auth_rate_bucket (bucket_key, bucket_start, attempts)
                VALUES (:key, date_bin(interval '15 minutes', statement_timestamp(), timestamptz '2000-01-01 UTC'), 1)
                ON CONFLICT (bucket_key, bucket_start) DO UPDATE
                SET attempts = auth_rate_bucket.attempts + 1
                WHERE auth_rate_bucket.attempts < :limit
                RETURNING attempts
                """).param("key", action + ":" + AuthService.digest(address)).param("limit", limit)
                .query(Integer.class).optional().isPresent();
        if (!allowed) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        jdbc.sql("DELETE FROM auth_rate_bucket WHERE bucket_start < now() - interval '1 hour'").update();
    }
}
