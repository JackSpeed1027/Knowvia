package com.knowvia.core.model;

import java.util.UUID;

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

    void save(UUID workspace, byte[] encrypted) {
        // 单语句更新只影响自身空间，重复保存不会产生额外记录。
        jdbc.sql("""
                INSERT INTO workspace_model_credential(workspace_id, encrypted_key) VALUES (:space, :key)
                ON CONFLICT (workspace_id) DO UPDATE SET encrypted_key=excluded.encrypted_key, updated_at=now()
                """).param("space", workspace).param("key", encrypted).update();
    }

    byte[] encryptedKey(UUID workspace) {
        return jdbc.sql("SELECT encrypted_key FROM workspace_model_credential WHERE workspace_id=:space")
                .param("space", workspace).query((row, index) -> row.getBytes(1)).optional().orElse(null);
    }
}
