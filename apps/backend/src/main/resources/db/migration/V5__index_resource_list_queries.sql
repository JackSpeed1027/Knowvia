-- 两个列表共用资料表。按空间和稳定的时间、ID 顺序分页。
CREATE INDEX resource_workspace_recent ON resource (workspace_id, created_at DESC, id DESC);
COMMENT ON INDEX resource_workspace_recent IS '全部资料按空间、创建时间和资料 ID 分页';

-- 部分索引仅包含待整理资料，供收件箱列表及计数使用。
CREATE INDEX resource_inbox_recent ON resource (workspace_id, created_at DESC, id DESC)
    WHERE organization_status = 'pending';
COMMENT ON INDEX resource_inbox_recent IS '待整理资料的排序与计数';
