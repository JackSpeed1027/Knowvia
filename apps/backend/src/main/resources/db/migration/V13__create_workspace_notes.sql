CREATE TABLE workspace_note (
    workspace_id uuid NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
    markdown text NOT NULL,
    version bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, id)
);
CREATE INDEX workspace_note_recent ON workspace_note (workspace_id, updated_at DESC, id DESC);
COMMENT ON TABLE workspace_note IS '用户正式保存的 Markdown 笔记。';
COMMENT ON COLUMN workspace_note.workspace_id IS '所属私有工作空间。';
COMMENT ON COLUMN workspace_note.id IS '笔记标识，创建时兼作幂等键。';
COMMENT ON COLUMN workspace_note.title IS '用户填写的标题。';
COMMENT ON COLUMN workspace_note.markdown IS '原样保存的 Markdown 正文。';
COMMENT ON COLUMN workspace_note.version IS '标题和正文的乐观锁版本，独立摘录不修改此版本。';
COMMENT ON COLUMN workspace_note.updated_at IS '最近一次正文保存或追加摘录的时间。';

CREATE TABLE workspace_note_version (
    workspace_id uuid NOT NULL,
    note_id uuid NOT NULL,
    version bigint NOT NULL,
    title text NOT NULL,
    markdown text NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, note_id, version),
    FOREIGN KEY (workspace_id, note_id) REFERENCES workspace_note(workspace_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE workspace_note_version IS '每次有变化的正式保存生成的不可变快照。';
COMMENT ON COLUMN workspace_note_version.workspace_id IS '所属私有工作空间。';
COMMENT ON COLUMN workspace_note_version.note_id IS '对应的正式笔记。';
COMMENT ON COLUMN workspace_note_version.version IS '快照对应的正文版本。';
COMMENT ON COLUMN workspace_note_version.title IS '保存时的笔记标题。';
COMMENT ON COLUMN workspace_note_version.markdown IS '保存时的 Markdown。';
COMMENT ON COLUMN workspace_note_version.saved_at IS '快照生成时间。';

CREATE TABLE workspace_note_excerpt (
    workspace_id uuid NOT NULL,
    id uuid NOT NULL,
    note_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    body_version text NOT NULL,
    paragraph integer NOT NULL CHECK (paragraph > 0),
    quote text NOT NULL,
    source_title text NOT NULL,
    source_url text NOT NULL,
    captured_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, id),
    FOREIGN KEY (workspace_id, note_id) REFERENCES workspace_note(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX workspace_note_excerpt_note ON workspace_note_excerpt (workspace_id,note_id,captured_at,id);
COMMENT ON TABLE workspace_note_excerpt IS '与正文独立追加的原文证据，保留来源快照。';
COMMENT ON COLUMN workspace_note_excerpt.workspace_id IS '所属私有工作空间。';
COMMENT ON COLUMN workspace_note_excerpt.id IS '摘录请求幂等键。';
COMMENT ON COLUMN workspace_note_excerpt.note_id IS '保存摘录的笔记。';
COMMENT ON COLUMN workspace_note_excerpt.resource_id IS '捕获时已授权的资料，保留历史来源标识。';
COMMENT ON COLUMN workspace_note_excerpt.body_version IS '捕获时校验过的正文指纹。';
COMMENT ON COLUMN workspace_note_excerpt.paragraph IS '捕获时对应的段落编号，从一开始。';
COMMENT ON COLUMN workspace_note_excerpt.quote IS '经过原文逐字校验的摘录。';
COMMENT ON COLUMN workspace_note_excerpt.source_title IS '捕获时的资料标题。';
COMMENT ON COLUMN workspace_note_excerpt.source_url IS '捕获时的原网页链接。';
COMMENT ON COLUMN workspace_note_excerpt.captured_at IS '摘录写入时间。';
