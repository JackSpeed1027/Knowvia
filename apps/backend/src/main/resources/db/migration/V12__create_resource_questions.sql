CREATE TABLE resource_question (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    id uuid NOT NULL,
    body_version text NOT NULL,
    question text NOT NULL,
    selected_paragraph integer CHECK (selected_paragraph > 0),
    selected_text text,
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
    PRIMARY KEY (workspace_id, resource_id, id),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource(workspace_id, id) ON DELETE CASCADE,
    CHECK ((selected_paragraph IS NULL) = (selected_text IS NULL))
);
CREATE UNIQUE INDEX resource_question_active ON resource_question (workspace_id, resource_id)
    WHERE status IN ('queued', 'running');
CREATE INDEX resource_question_queue ON resource_question (updated_at, id)
    WHERE status IN ('queued', 'running');
CREATE INDEX resource_question_history ON resource_question (workspace_id, resource_id, updated_at DESC, id DESC);

COMMENT ON TABLE resource_question IS '单篇资料的问答历史，每条记录保存用户问题、模型任务及可核验回答。';
COMMENT ON COLUMN resource_question.workspace_id IS '问题所属的私有工作空间。';
COMMENT ON COLUMN resource_question.resource_id IS '提问所针对的资料。';
COMMENT ON COLUMN resource_question.id IS '同一资料中客户端生成的幂等请求标识。';
COMMENT ON COLUMN resource_question.body_version IS '选段和引用所绑定的正文指纹。';
COMMENT ON COLUMN resource_question.question IS '用户输入的问题。';
COMMENT ON COLUMN resource_question.selected_paragraph IS '选段对应的正文段落编号，从一开始。';
COMMENT ON COLUMN resource_question.selected_text IS '已按照原文验证的选段文字。';
COMMENT ON COLUMN resource_question.provider IS '入队时选择的模型供应商。';
COMMENT ON COLUMN resource_question.model IS '入队时选择的模型，成功后记录供应商实际返回的模型名。';
COMMENT ON COLUMN resource_question.status IS '提问任务状态，包括排队、运行、完成和失败。';
COMMENT ON COLUMN resource_question.answer IS '已核验的回答、原文引文和上下文范围。';
COMMENT ON COLUMN resource_question.error_code IS '用户可见的归一化错误类别。';
COMMENT ON COLUMN resource_question.retry_at IS '供应商要求的最早重试时间。';
COMMENT ON COLUMN resource_question.attempts IS '领取次数，限制手动重试与异常中断后的自动接管。';
COMMENT ON COLUMN resource_question.claim_id IS '当前工作进程的领取标识。';
COMMENT ON COLUMN resource_question.lease_until IS '工作进程可提交结果的租约截止时间。';
COMMENT ON COLUMN resource_question.created_at IS '问题首次提交时间。';
COMMENT ON COLUMN resource_question.updated_at IS '问答任务最近一次状态变更时间。';
