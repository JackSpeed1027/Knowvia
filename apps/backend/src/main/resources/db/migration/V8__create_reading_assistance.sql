ALTER TABLE web_content ADD COLUMN headings jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN web_content.headings IS '原网页标题级别及其在纯文本中的 UTF-16 位置，旧记录默认为无目录。';

CREATE TABLE reading_assistance (
    resource_id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL,
    body_version text NOT NULL,
    status text NOT NULL CHECK (status IN ('queued', 'running', 'ready', 'failed')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    claim_id uuid,
    lease_until timestamptz,
    result jsonb,
    provider_model text,
    error_code text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource (workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX reading_assistance_queue ON reading_assistance (updated_at, resource_id)
    WHERE status IN ('queued', 'running');
COMMENT ON INDEX reading_assistance_queue IS '查找排队或租约到期的阅读辅助任务。';
COMMENT ON TABLE reading_assistance IS '资料最近一次明确发起的阅读辅助任务及其结构化结果。';
COMMENT ON COLUMN reading_assistance.resource_id IS '资料 ID，同一份资料只维护一个当前任务。';
COMMENT ON COLUMN reading_assistance.workspace_id IS '空间 ID，用于资料归属及隔离。';
COMMENT ON COLUMN reading_assistance.body_version IS '生成时正文指纹，定位只能用于对应版本。';
COMMENT ON COLUMN reading_assistance.status IS '任务状态：排队、运行、完成或失败。';
COMMENT ON COLUMN reading_assistance.attempts IS '当前正文版本已领取次数，包括租约过期后的恢复。';
COMMENT ON COLUMN reading_assistance.claim_id IS '一次领取的唯一标识，防止过期工作进程写回。';
COMMENT ON COLUMN reading_assistance.lease_until IS '领取失效时间，进程退出后可以恢复任务。';
COMMENT ON COLUMN reading_assistance.result IS '已验证的梗概、重点、导航及实际覆盖范围。';
COMMENT ON COLUMN reading_assistance.provider_model IS '模型服务报告的模型名，缺省时取配置的模型名。';
COMMENT ON COLUMN reading_assistance.error_code IS '面向用户的失败类别，不含密钥、正文或底层错误。';
COMMENT ON COLUMN reading_assistance.updated_at IS '任务最近一次状态变化时间。';
