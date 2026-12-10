ALTER TABLE web_content ADD COLUMN video_checkpoint jsonb;
COMMENT ON COLUMN web_content.video_checkpoint IS '最近完成的转写检查点，记录音轨与模型指纹、已处理秒数、总秒数和已确认的转录片段；完成后随转录发布清除';
