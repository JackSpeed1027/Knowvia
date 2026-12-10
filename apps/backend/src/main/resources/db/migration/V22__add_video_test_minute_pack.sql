ALTER TABLE web_content
    ADD COLUMN video_cloud_settled_seconds integer NOT NULL DEFAULT 0 CHECK (video_cloud_settled_seconds BETWEEN 0 AND 3600),
    ADD COLUMN video_cloud_unresolved_seconds integer NOT NULL DEFAULT 0 CHECK (video_cloud_unresolved_seconds BETWEEN 0 AND 3600);

-- 将旧版已成功的快转预留转换为结算，其他可确认结束的预留释放。
UPDATE web_content
SET video_cloud_settled_seconds=CASE WHEN video_cloud_usage_ms IS NOT NULL OR
        (status='ready' AND video_phase='video_cloud_asr')
    THEN LEAST(video_cloud_reserved_seconds, COALESCE((video_cloud_usage_ms+999)/1000, video_cloud_reserved_seconds))
    ELSE 0 END,
    video_cloud_reserved_seconds=CASE WHEN
        status IN ('queued','fetching') AND video_mode='cloud' OR status='failed'
        AND video_cloud_checkpoint->>'cloudState' IN ('accepted','submitting')
    THEN video_cloud_reserved_seconds ELSE 0 END
WHERE video_cloud_reserved_seconds>0;

COMMENT ON COLUMN web_content.video_cloud_reserved_seconds IS '当前资料在所属工作空间测试分钟包中的预留秒数';
COMMENT ON COLUMN web_content.video_cloud_settled_seconds IS '已发布的云端转录占用的测试秒数，优先按有效语音取整，最多为预留秒数';
COMMENT ON COLUMN web_content.video_cloud_unresolved_seconds IS '改用本机后仍可能发生的供应商用量，仅占部署保护额度';

CREATE INDEX web_content_cloud_pack_balance ON web_content(workspace_id)
    WHERE video_cloud_reserved_seconds>0 OR video_cloud_settled_seconds>0;
COMMENT ON INDEX web_content_cloud_pack_balance IS '仅扫描已预留或已结算的资料计算工作空间测试分钟包';
