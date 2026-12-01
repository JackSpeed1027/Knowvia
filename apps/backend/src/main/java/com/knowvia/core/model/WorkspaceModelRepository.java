package com.knowvia.core.model;

import java.util.UUID;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 只持久化密文。单条记录的读取和写入都使用经过授权的空间 ID。 */
@Repository
class WorkspaceModelRepository {
    private final JdbcClient jdbc;

    WorkspaceModelRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    boolean isEmpty() {
        return !jdbc.sql("SELECT EXISTS (SELECT 1 FROM workspace_model_credential)").query(Boolean.class).single();
    }

    void save(UUID workspace, String provider, String model, byte[] encrypted) {
        // 同一空间同一供应商的密钥更换是原子的，不修改其他供应商的密文。
        jdbc.sql("""
                INSERT INTO workspace_model_credential(workspace_id, provider, model, encrypted_key)
                VALUES (:space, :provider, :model, :key)
                ON CONFLICT (workspace_id, provider) DO UPDATE SET
                    encrypted_key=excluded.encrypted_key, model=excluded.model, updated_at=now()
                """).param("space", workspace).param("provider", provider).param("model", model).param("key", encrypted).update();
    }

    boolean updateModel(UUID workspace, String provider, String model) {
        return jdbc.sql("""
                UPDATE workspace_model_credential SET model=:model, updated_at=now()
                WHERE workspace_id=:space AND provider=:provider
                """).param("space", workspace).param("provider", provider).param("model", model).update() == 1;
    }

    void select(UUID workspace, String provider) {
        jdbc.sql("""
                INSERT INTO workspace_model_selection(workspace_id, provider) VALUES (:space, :provider)
                ON CONFLICT (workspace_id) DO UPDATE SET provider=excluded.provider
                """).param("space", workspace).param("provider", provider).update();
    }

    byte[] encryptedKey(UUID workspace, String provider) {
        return jdbc.sql("SELECT encrypted_key FROM workspace_model_credential WHERE workspace_id=:space AND provider=:provider")
                .param("space", workspace).param("provider", provider).query((row, index) -> row.getBytes(1)).optional().orElse(null);
    }

    Map<String, Profile> profiles(UUID workspace) {
        return jdbc.sql("""
                SELECT c.provider, c.model, (s.provider IS NOT NULL) AS active
                FROM workspace_model_credential c
                LEFT JOIN workspace_model_selection s ON s.workspace_id=c.workspace_id AND s.provider=c.provider
                WHERE c.workspace_id=:space
                """).param("space", workspace).query((row, index) ->
                    new Profile(row.getString("provider"), row.getString("model"), row.getBoolean("active")))
                .list().stream().collect(Collectors.toMap(Profile::provider, profile -> profile));
    }

    record Profile(String provider, String model, boolean active) {}
}
