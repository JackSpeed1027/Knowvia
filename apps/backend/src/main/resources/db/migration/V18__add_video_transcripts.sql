ALTER TABLE web_content DROP CONSTRAINT web_content_content_kind_check;
ALTER TABLE web_content ADD CONSTRAINT web_content_content_kind_check
    CHECK (content_kind IN ('article', 'product', 'web', 'video'));
ALTER TABLE web_content ADD COLUMN video_phase text
    CHECK (video_phase IN ('video_source', 'video_audio', 'video_transcribing', 'video_subtitle', 'video_asr'));
COMMENT ON COLUMN web_content.content_kind IS '来源类型：文章、商品页、普通网页或视频；空表示尚未识别';
COMMENT ON COLUMN web_content.video_phase IS '视频任务最近达到的阶段；成功后保留字幕或本机转写的来源类型';
