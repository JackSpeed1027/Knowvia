import { useState, type FormEvent } from "react";
import { Modal } from "../components/shared";
import { InlineNotice } from "../components/WorkspaceUI";
import { workspaceError, type Classified, type Folder, type LibraryApi, type Tag } from "../services/libraryDebugApi";

/** 分类编辑保留服务端版本与未加载关联，只修改专题和标签，不改变收件箱状态。 */
export function ResourceClassificationDialog({ item, api, folders, tags, onClose, onSaved }: {
  item: Classified;
  api: LibraryApi;
  folders: Folder[];
  tags: Tag[];
  onClose: () => void;
  onSaved: (item: Classified) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const missingFolders = item.folderIds.filter((id) => !folders.some((choice) => choice.id === id));
      const missingTags = item.tagIds.filter((id) => !tags.some((choice) => choice.id === id));
      const saved = await api.saveClassification(item.resource,
        [...fields.getAll("folder").map(String), ...missingFolders],
        [...fields.getAll("tag").map(String), ...missingTags]);
      onSaved(saved.body);
    } catch (failure) {
      setError(workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="编辑资料分类" close={onClose} className="classification-dialog">
    <form className="real-workspace-form classification-form" onSubmit={submit}>
      <p className="form-introduction">分类保存后不会改变资料的待整理或已整理状态。</p>
      <fieldset><legend>专题</legend><div className="classification-options">
        {folders.map((folder) => <label key={folder.id}><input type="checkbox" name="folder" value={folder.id}
          defaultChecked={item.folderIds.includes(folder.id)} disabled={busy} />{folder.name}</label>)}
        {folders.length === 0 && <p>还没有专题，可先从侧边栏创建。</p>}
      </div></fieldset>
      <fieldset><legend>标签</legend><div className="classification-options">
        {tags.map((tag) => <label key={tag.id}><input type="checkbox" name="tag" value={tag.id}
          defaultChecked={item.tagIds.includes(tag.id)} disabled={busy} />{tag.name}</label>)}
        {tags.length === 0 && <p>还没有标签。</p>}
      </div></fieldset>
      {error && <InlineNotice tone="danger">{error}</InlineNotice>}
      <div className="dialog-actions"><button type="button" disabled={busy} onClick={onClose}>取消</button>
        <button type="submit" className="primary" disabled={busy}>{busy ? "正在保存…" : "保存分类"}</button></div>
    </form>
  </Modal>;
}
