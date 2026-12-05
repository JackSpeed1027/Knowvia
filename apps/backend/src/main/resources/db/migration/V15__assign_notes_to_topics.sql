-- 专题删除时解除归属，保留个人笔记、版本和引文。
ALTER TABLE workspace_note ADD COLUMN folder_id uuid;
ALTER TABLE workspace_note ADD CONSTRAINT workspace_note_topic_fk
    FOREIGN KEY (workspace_id, folder_id) REFERENCES folder(workspace_id, id) ON DELETE SET NULL (folder_id);
CREATE INDEX workspace_note_topic_recent ON workspace_note(workspace_id, folder_id, updated_at DESC, id DESC)
    WHERE folder_id IS NOT NULL;
COMMENT ON COLUMN workspace_note.folder_id IS '笔记所属专题，历史笔记或未归类笔记可为空。';
