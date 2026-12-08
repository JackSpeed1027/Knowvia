CREATE TABLE discussion_snapshot (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    id uuid NOT NULL,
    source text NOT NULL,
    coverage text NOT NULL CHECK (coverage IN ('unknown', 'partial', 'complete')),
    comment_count integer NOT NULL CHECK (comment_count BETWEEN 1 AND 2000),
    content_hash char(64) NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, resource_id, id),
    UNIQUE (workspace_id, resource_id, content_hash),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX discussion_snapshot_recent ON discussion_snapshot(workspace_id, resource_id, imported_at DESC, id DESC);

CREATE TABLE discussion_comment (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    snapshot_id uuid NOT NULL,
    position integer NOT NULL CHECK (position > 0),
    source_id text NOT NULL,
    parent_source_id text,
    body text NOT NULL,
    author text,
    source_url text,
    PRIMARY KEY (workspace_id, resource_id, snapshot_id, position),
    UNIQUE (workspace_id, resource_id, snapshot_id, source_id),
    FOREIGN KEY (workspace_id, resource_id, snapshot_id)
        REFERENCES discussion_snapshot(workspace_id, resource_id, id) ON DELETE CASCADE
);

COMMENT ON TABLE discussion_snapshot IS '资料下用户导入的不可变社区讨论快照，与网页正文独立。';
COMMENT ON COLUMN discussion_snapshot.workspace_id IS '所属私人工作空间。';
COMMENT ON COLUMN discussion_snapshot.resource_id IS '讨论关联的资料。';
COMMENT ON COLUMN discussion_snapshot.id IS '服务端分配的快照标识。';
COMMENT ON COLUMN discussion_snapshot.source IS '导入者填写的来源名称。';
COMMENT ON COLUMN discussion_snapshot.coverage IS '导入者声明的来源覆盖范围，未得到平台验证。';
COMMENT ON COLUMN discussion_snapshot.comment_count IS '服务端校验后实际保存的评论和回复数量。';
COMMENT ON COLUMN discussion_snapshot.content_hash IS '规范化元数据与评论内容的 SHA-256 幂等指纹。';
COMMENT ON COLUMN discussion_snapshot.imported_at IS '服务端首次保存此快照的时间。';
COMMENT ON TABLE discussion_comment IS '快照内的原始评论和回复，保留导入顺序。';
COMMENT ON COLUMN discussion_comment.workspace_id IS '所属私人工作空间。';
COMMENT ON COLUMN discussion_comment.resource_id IS '评论所关联资料。';
COMMENT ON COLUMN discussion_comment.snapshot_id IS '所属不可变讨论快照。';
COMMENT ON COLUMN discussion_comment.position IS '从一开始的导入顺序，也是分页游标。';
COMMENT ON COLUMN discussion_comment.source_id IS '原来源中的评论标识，在同一快照内唯一。';
COMMENT ON COLUMN discussion_comment.parent_source_id IS '原来源中的父评论标识，部分快照可缺少对应父评论。';
COMMENT ON COLUMN discussion_comment.body IS '原始评论正文，按纯文本保存。';
COMMENT ON COLUMN discussion_comment.author IS '可选的原站作者展示名。';
COMMENT ON COLUMN discussion_comment.source_url IS '可选的 HTTP(S) 原评论链接；服务端不访问该地址。';
