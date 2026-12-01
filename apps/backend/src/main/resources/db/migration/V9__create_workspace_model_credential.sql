CREATE TABLE workspace_model_credential (
    workspace_id uuid PRIMARY KEY REFERENCES workspace(id) ON DELETE CASCADE,
    encrypted_key bytea NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE workspace_model_credential IS '工作空间的 DeepSeek 凭据，仅保存经过认证加密的密文。';
COMMENT ON COLUMN workspace_model_credential.workspace_id IS '归属的私有工作空间，每个空间最多一条配置。';
COMMENT ON COLUMN workspace_model_credential.encrypted_key IS 'AES-GCM 随机 nonce 与密文，使用空间 ID 绑定归属。';
COMMENT ON COLUMN workspace_model_credential.updated_at IS '凭据最近一次保存时间。';
