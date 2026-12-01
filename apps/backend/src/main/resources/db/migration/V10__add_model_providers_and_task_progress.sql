ALTER TABLE workspace_model_credential
    ADD COLUMN provider text NOT NULL DEFAULT 'deepseek',
    ADD COLUMN model text,
    DROP CONSTRAINT workspace_model_credential_pkey,
    ADD PRIMARY KEY (workspace_id, provider);
COMMENT ON COLUMN workspace_model_credential.workspace_id IS '凭据归属空间，与供应商标识共同唯一。';
COMMENT ON COLUMN workspace_model_credential.provider IS '服务端预设的模型供应商标识，原有配置归入 DeepSeek。';
COMMENT ON COLUMN workspace_model_credential.model IS '此空间为该供应商选用的模型，旧记录为空时沿用 DeepSeek 服务端默认值。';

CREATE TABLE workspace_model_selection (
    workspace_id uuid PRIMARY KEY,
    provider text NOT NULL,
    FOREIGN KEY (workspace_id, provider) REFERENCES workspace_model_credential(workspace_id, provider) ON DELETE CASCADE
);
COMMENT ON TABLE workspace_model_selection IS '工作空间用于发起新模型任务的默认供应商。';
COMMENT ON COLUMN workspace_model_selection.workspace_id IS '归属空间，与该空间已保存的供应商配置关联。';
COMMENT ON COLUMN workspace_model_selection.provider IS '当前选用的供应商标识。';
-- 延续所有旧空间的调用选择，原密文与原有正文结果保持。
INSERT INTO workspace_model_selection(workspace_id, provider)
SELECT workspace_id, provider FROM workspace_model_credential;

ALTER TABLE reading_assistance
    ADD COLUMN provider text,
    ADD COLUMN requested_model text,
    ADD COLUMN started_at timestamptz,
    ADD COLUMN phase text CHECK (phase IN ('preparing', 'waiting_model', 'validating')),
    ADD COLUMN error_http_status integer,
    ADD COLUMN retry_at timestamptz;
COMMENT ON COLUMN reading_assistance.provider IS '入队时绑定的供应商。旧任务为空，按兼容路径处理。';
COMMENT ON COLUMN reading_assistance.requested_model IS '入队时选择的模型，区别于供应商实际返回的模型名。';
COMMENT ON COLUMN reading_assistance.started_at IS '首次领取时间，用于重载后恢复用时展示。';
COMMENT ON COLUMN reading_assistance.phase IS '已到达的任务阶段，由持有有效租约的工作进程更新。';
COMMENT ON COLUMN reading_assistance.error_http_status IS '供应商返回的 HTTP 状态，网络错误时为空。';
COMMENT ON COLUMN reading_assistance.retry_at IS '供应商明确要求等待的最早重试时间。';
