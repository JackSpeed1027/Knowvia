CREATE TABLE web_content (
    resource_id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','fetching','ready','failed')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    claim_id uuid,
    lease_until timestamptz,
    title text,
    body text,
    source_url text,
    error_code text,
    retryable boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource (workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX web_content_work_queue ON web_content (updated_at, resource_id)
    WHERE status IN ('queued', 'fetching');
COMMENT ON INDEX web_content_work_queue IS '查找待处理及租约到期的网页提取任务';

COMMENT ON TABLE web_content IS '网页正文、异步提取状态和重试记录，每条资料最多一项。';
COMMENT ON COLUMN web_content.resource_id IS '原始资料 ID，收藏和重试复用该记录';
COMMENT ON COLUMN web_content.workspace_id IS '资料归属空间，用于隔离正文读写';
COMMENT ON COLUMN web_content.status IS '提取状态：排队、正在提取、就绪或失败';
COMMENT ON COLUMN web_content.attempts IS '已领取的提取次数，上限为三次';
COMMENT ON COLUMN web_content.claim_id IS '单次领取标识，用于拒绝过期工作进程写回';
COMMENT ON COLUMN web_content.lease_until IS '领取到期时间，进程中断后可恢复任务';
COMMENT ON COLUMN web_content.title IS '网页中提取到的标题，独立于用户为收藏填写的标题';
COMMENT ON COLUMN web_content.body IS '提取并限制长度的纯文本正文';
COMMENT ON COLUMN web_content.source_url IS '通过地址校验后的最终网页 URL';
COMMENT ON COLUMN web_content.error_code IS '面向用户的失败类别，不记录正文或底层异常';
COMMENT ON COLUMN web_content.retryable IS '失败属于临时故障且尚可重试';
COMMENT ON COLUMN web_content.updated_at IS '最近一次状态变化时间';
