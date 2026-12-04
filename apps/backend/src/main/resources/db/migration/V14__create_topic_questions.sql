CREATE TABLE topic_question (
    workspace_id uuid NOT NULL,
    folder_id uuid NOT NULL,
    id uuid NOT NULL,
    question text NOT NULL CHECK (length(question) BETWEEN 1 AND 600),
    sources jsonb NOT NULL CHECK (jsonb_array_length(sources) BETWEEN 2 AND 4),
    provider text NOT NULL,
    model text NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','ready','failed')),
    answer jsonb,
    error_code text,
    retry_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    claim_id uuid,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, folder_id, id),
    FOREIGN KEY (workspace_id, folder_id) REFERENCES folder(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX topic_question_active ON topic_question (workspace_id, folder_id)
    WHERE status IN ('queued', 'running');
CREATE INDEX topic_question_queue ON topic_question (updated_at, id)
    WHERE status IN ('queued', 'running');
CREATE INDEX topic_question_history ON topic_question(workspace_id, folder_id, updated_at DESC, id DESC);

COMMENT ON TABLE topic_question IS '专题内多篇网页问答与持久化执行状态。';
COMMENT ON COLUMN topic_question.workspace_id IS '拥有此任务的私人工作空间。';
COMMENT ON COLUMN topic_question.folder_id IS '用户提问时所选的专题。';
COMMENT ON COLUMN topic_question.id IS '客户端生成的请求幂等标识。';
COMMENT ON COLUMN topic_question.question IS '用户提交的问题。';
COMMENT ON COLUMN topic_question.sources IS '提交时的资料 ID、展示标题及正文指纹，不包含整篇正文。';
COMMENT ON COLUMN topic_question.provider IS '入队时选定的模型供应商。';
COMMENT ON COLUMN topic_question.model IS '入队模型，成功后记录实际响应使用的模型。';
COMMENT ON COLUMN topic_question.status IS '排队、执行、完成或失败。';
COMMENT ON COLUMN topic_question.answer IS '回答及经核验的资料版本、段落、原文引文。';
COMMENT ON COLUMN topic_question.error_code IS '可映射到用户提示的归一化错误码。';
COMMENT ON COLUMN topic_question.retry_at IS '供应商要求的最早重试时间。';
COMMENT ON COLUMN topic_question.attempts IS '已领取的次数，包括首次执行、重试和租约恢复。';
COMMENT ON COLUMN topic_question.claim_id IS '当前执行者的租约标识。';
COMMENT ON COLUMN topic_question.lease_until IS '执行者可回写任务结果的截止时间。';
COMMENT ON COLUMN topic_question.created_at IS '首次提交时间。';
COMMENT ON COLUMN topic_question.updated_at IS '最近状态变更时间。';
