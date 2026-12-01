ALTER TABLE web_content
    ADD COLUMN source_description text,
    ADD COLUMN retry_at timestamptz;
COMMENT ON COLUMN web_content.source_description IS '网页自身提供的简述，区别于正文和 AI 摘要。';
COMMENT ON COLUMN web_content.retry_at IS '该资料可再次手动发起提取的最早时间，旧失败记录可立即重试。';
COMMENT ON COLUMN web_content.attempts IS '本轮任务已领取次数，上限三次；用户手动开启的新一轮重新计数。';
COMMENT ON COLUMN web_content.retryable IS '兼容字段。是否可手动重试由当前状态和 retry_at 决定。';
