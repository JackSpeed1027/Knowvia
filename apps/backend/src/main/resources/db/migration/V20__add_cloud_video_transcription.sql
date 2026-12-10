ALTER TABLE web_content DROP CONSTRAINT web_content_status_check;
ALTER TABLE web_content ADD CONSTRAINT web_content_status_check
    CHECK (status IN ('queued', 'fetching', 'awaiting_transcription', 'ready', 'failed'));

ALTER TABLE web_content DROP CONSTRAINT web_content_video_phase_check;
ALTER TABLE web_content ADD CONSTRAINT web_content_video_phase_check
    CHECK (video_phase IN ('video_source', 'video_audio', 'video_transcribing', 'video_subtitle', 'video_asr',
        'video_cloud_upload', 'video_cloud_queued', 'video_cloud_running', 'video_cloud_asr'));

ALTER TABLE web_content
    ADD COLUMN video_mode text CHECK (video_mode IN ('local', 'cloud')),
    ADD COLUMN video_duration_seconds integer CHECK (video_duration_seconds BETWEEN 1 AND 3600),
    ADD COLUMN video_cloud_reserved_seconds integer NOT NULL DEFAULT 0 CHECK (video_cloud_reserved_seconds BETWEEN 0 AND 3600),
    ADD COLUMN video_cloud_usage_ms integer CHECK (video_cloud_usage_ms >= 0),
    ADD COLUMN video_cloud_checkpoint jsonb;

COMMENT ON COLUMN web_content.status IS '提取状态：排队、正在提取、等待选择转写方式、就绪或失败';
COMMENT ON COLUMN web_content.video_phase IS '视频处理阶段；完成后保留字幕、本机转写或云端快转来源';
COMMENT ON COLUMN web_content.video_mode IS '用户选择的转写方式；空表示使用部署默认行为';
COMMENT ON COLUMN web_content.video_duration_seconds IS '取源时确认的当前分 P 时长，向上取整后用于快转额度估算';
COMMENT ON COLUMN web_content.video_cloud_reserved_seconds IS '该资料预留的部署测试额度秒数，重复提交或重试复用';
COMMENT ON COLUMN web_content.video_cloud_usage_ms IS '云端供应商实际返回的有效语音时长，单位毫秒';
COMMENT ON COLUMN web_content.video_cloud_checkpoint IS '仅后台可读的云端提交保护标记及任务 ID，与本机检查点独立';
