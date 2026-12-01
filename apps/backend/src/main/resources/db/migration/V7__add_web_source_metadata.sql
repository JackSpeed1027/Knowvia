-- 旧正文保留原样。类型为空表示提取结果来自旧规则，可由用户重新提取。
ALTER TABLE web_content
    ADD COLUMN content_kind text CHECK (content_kind IN ('article', 'product', 'web')),
    ADD COLUMN author text,
    ADD COLUMN published_on date;
COMMENT ON COLUMN web_content.content_kind IS '已识别的来源类型，空表示尚未按新版规则确认';
COMMENT ON COLUMN web_content.author IS '网页明确提供的文章作者，可为空';
COMMENT ON COLUMN web_content.published_on IS '来源声明的发布日期，可为空';
