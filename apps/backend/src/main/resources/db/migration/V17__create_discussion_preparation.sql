CREATE TABLE discussion_preparation (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    snapshot_id uuid NOT NULL,
    rules_version text NOT NULL,
    report jsonb NOT NULL,
    PRIMARY KEY (workspace_id, resource_id, snapshot_id, rules_version),
    FOREIGN KEY (workspace_id, resource_id, snapshot_id)
        REFERENCES discussion_snapshot(workspace_id, resource_id, id) ON DELETE CASCADE
);

COMMENT ON TABLE discussion_preparation IS '按快照和规则版本保存本地清洗统计、排除原因与估算。';
COMMENT ON COLUMN discussion_preparation.workspace_id IS '讨论快照所属私人工作空间。';
COMMENT ON COLUMN discussion_preparation.resource_id IS '讨论关联的资料标识。';
COMMENT ON COLUMN discussion_preparation.snapshot_id IS '作为本次清洗输入的不可变快照。';
COMMENT ON COLUMN discussion_preparation.rules_version IS '本地清洗与材料估算规则版本。';
COMMENT ON COLUMN discussion_preparation.report IS '实际覆盖量、按评论 ID 记录的排除原因及材料 Token 估算区间。';
