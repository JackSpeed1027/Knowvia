CREATE TABLE video_visual_report (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    body_version text NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','ready','failed')),
    attempts integer NOT NULL DEFAULT 0,
    claim_id uuid,
    lease_until timestamptz,
    vision_model text,
    source_url text NOT NULL,
    candidates jsonb NOT NULL,
    frames jsonb,
    error_code text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, resource_id, body_version),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX video_visual_report_queue ON video_visual_report(updated_at)
    WHERE status IN ('queued','running');
COMMENT ON INDEX video_visual_report_queue IS '领取排队与租约到期的画面报告任务';
COMMENT ON TABLE video_visual_report IS '按空间、资料和转录版本保存画面证据生成任务及产物';
COMMENT ON COLUMN video_visual_report.workspace_id IS '所属工作空间，用于隔离任务和私有截图';
COMMENT ON COLUMN video_visual_report.resource_id IS '截图对应的原始视频资料';
COMMENT ON COLUMN video_visual_report.body_version IS '生成时使用的转录指纹，旧笔记可继续查看对应版本';
COMMENT ON COLUMN video_visual_report.status IS '排队、运行、就绪或失败';
COMMENT ON COLUMN video_visual_report.attempts IS '本轮任务被领取的次数';
COMMENT ON COLUMN video_visual_report.claim_id IS '后台领取标识，防止过期工作进程写回';
COMMENT ON COLUMN video_visual_report.lease_until IS '后台领取有效期';
COMMENT ON COLUMN video_visual_report.vision_model IS '用户明确授权的视觉模型，空表示仅本机抽帧';
COMMENT ON COLUMN video_visual_report.source_url IS '生成时核验的 B 站分 P 规范链接';
COMMENT ON COLUMN video_visual_report.candidates IS '与文字摘要对应的转录段号、候选时间与文字';
COMMENT ON COLUMN video_visual_report.frames IS '筛选后的少量 JPEG、实际时间戳和可选画面说明';
COMMENT ON COLUMN video_visual_report.error_code IS '抽帧失败或视觉分析降级类别';
COMMENT ON COLUMN video_visual_report.updated_at IS '任务状态最后更新时间';
