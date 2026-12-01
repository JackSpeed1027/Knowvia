import { useEffect, useState, type FormEvent } from "react";
import { IconTile, Modal } from "../components/shared";
import { AuthRequestError } from "../services/authApi";
import { WebReader, resourceDisplayTitle, webContentLabel } from "./WebReader";
import { workspaceError, type LibraryApi, type Classified, type Folder, type Resource, type ResourcePage, type Tag } from "../services/libraryDebugApi";

type Props = {
  api: LibraryApi;
  view: "inbox" | "resources";
  folderId?: string;
  initialTagId?: string;
  folders: Folder[];
  tags: Tag[];
  revision: number;
  onCount: (count: number) => void;
  onExpired: () => void;
};

/** 同一资料列表服务于收件箱、全部资料及专题。每次切换筛选或分页都清空选择。 */
export function WorkspaceResources({ api, view, folderId, initialTagId, folders, tags, revision, onCount, onExpired }: Props) {
  const [page, setPage] = useState<ResourcePage>();
  const [tagId, setTagId] = useState(initialTagId ?? "");
  const [cursor, setCursor] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState("");
  const [reload, setReload] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<Classified>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.resources(view, cursor, folderId, tagId || undefined).then(({ body }) => {
      if (!active) return;
      setPage(body);
      onCount(body.inboxCount);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else {
        setPage(undefined);
        setError(workspaceError(failure));
      }
    }).finally(() => {
      if (active) setWaiting(false);
    });
    return () => { active = false; };
  }, [api, view, cursor, folderId, tagId, revision, reload, onCount, onExpired]);

  useEffect(() => {
    // 状态轮询保留当前页和用户选区，仅刷新服务端列表数据。
    if (error || !Object.values(page?.contentStatuses ?? {}).some((status) => status === "queued" || status === "fetching")) return;
    const timer = setTimeout(() => setReload((value) => value + 1), 3000);
    return () => clearTimeout(timer);
  }, [page, error, reload]);

  const activeSelection = page?.items.filter((item) =>
    item.organizationStatus === "pending" && selected.includes(item.id)).map((item) => item.id) ?? [];

  function load(next?: string) {
    setCursor(next);
    setSelected([]);
    setError("");
    setWaiting(true);
    setReload((value) => value + 1);
  }

  function showFailure(failure: unknown) {
    if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
    else setError(workspaceError(failure));
  }

  async function organize(action: () => Promise<{ body: { changedCount: number; inboxCount: number } }>, success: string) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const { body } = await action();
      onCount(body.inboxCount);
      load();
      setNotice(body.changedCount ? `${success} ${body.changedCount} 项。` : "资料状态已是最新。");
    } catch (failure) {
      showFailure(failure);
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(item: Resource) {
    setBusy(true);
    setError("");
    try {
      setDetail((await api.detail(item.id)).body);
    } catch (failure) {
      showFailure(failure);
    } finally {
      setBusy(false);
    }
  }

  const disabled = waiting || busy;
  return (
    <section className="card real-resource-list">
      <div className="bar">
        <label>标签筛选<select value={tagId} disabled={disabled} onChange={(event) => {
          setTagId(event.target.value);
          setNotice("");
          load();
        }}>
          <option value="">全部标签</option>
          {tags.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>整理时移入专题<select value={destination} disabled={disabled}
          onChange={(event) => setDestination(event.target.value)}>
          <option value="">保留当前分类</option>
          {folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button type="button" disabled={disabled || activeSelection.length === 0}
          onClick={() => organize(() => api.completeBatch(activeSelection, destination || null), "已整理")}>
          批量整理（{activeSelection.length} 项）
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => load()}>重试</button></p>}
      {waiting ? <p role="status">正在加载资料…</p> : page?.items.length === 0 ? (
        <p className="empty">{view === "inbox" ? "当前没有待整理资料。" : "暂无符合条件的资料。"}</p>
      ) : (
        <ul className="real-resource-items">
          {page?.items.map((item) => {
            const pending = item.organizationStatus === "pending";
            const title = resourceDisplayTitle(item, page.contentTitles?.[item.id]);
            return (
              <li key={item.id}>
                {pending && <input type="checkbox" aria-label={`选择 ${title}`} disabled={disabled}
                  checked={activeSelection.includes(item.id)} onChange={(event) => setSelected((previous) =>
                    event.target.checked ? [...previous, item.id] : previous.filter((id) => id !== item.id))} />}
                <IconTile type="网页" />
                <div className="real-resource-title">
                  <button type="button" className="title" onClick={() => openDetail(item)} disabled={disabled}>{title}</button>
                  <small>{pending ? "待整理" : "已整理"}</small>
                  <small>{webContentLabel(page.contentStatuses?.[item.id])}</small>
                </div>
                <div className="bar">
                  {pending ? <button type="button" disabled={disabled}
                    onClick={() => organize(() => api.complete(item.id, destination || null), "已整理")}>
                    {destination ? "移入专题并完成整理" : "确认整理"}
                  </button> : (
                    <button type="button" disabled={disabled}
                      onClick={() => organize(() => api.returnToInbox(item.id), "已放回收件箱")}>放回收件箱</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!waiting && (cursor || page?.nextCursor) && <div className="bar">
        {cursor && <button type="button" disabled={disabled} onClick={() => load()}>返回首屏</button>}
        {page?.nextCursor && <button type="button" disabled={disabled} onClick={() => load(page.nextCursor ?? undefined)}>下一页</button>}
      </div>}
      {detail && <ClassificationDialog key={detail.resource.id} item={detail} api={api} folders={folders} tags={tags}
        onClose={() => {
          setDetail(undefined);
          setReload((value) => value + 1);
        }} onSaved={(saved) => {
          setDetail(saved);
          setNotice("分类已保存。");
          load();
        }} />}
    </section>
  );
}

/** 概览、阅读和分类各自占一屏，分类提交后回到同一资料的概览。 */
function ClassificationDialog({ item, api, folders, tags, onClose, onSaved }: {
  item: Classified;
  api: LibraryApi;
  folders: Folder[];
  tags: Tag[];
  onClose: () => void;
  onSaved: (item: Classified) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      // 以打开详情时的版本和关联为基础，过期编辑由服务端拒绝。
      // 目录暂未加载到的现有关联仍需保留。
      const missingFolders = item.folderIds.filter((id) => !folders.some((choice) => choice.id === id));
      const missingTags = item.tagIds.filter((id) => !tags.some((choice) => choice.id === id));
      const saved = await api.saveClassification(item.resource,
        [...fields.getAll("folder").map(String), ...missingFolders],
        [...fields.getAll("tag").map(String), ...missingTags]);
      setEditing(false);
      onSaved(saved.body);
    } catch (failure) {
      setError(workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? "编辑分类" : "资料详情"} close={onClose} className="resource-reader-dialog">
      {!editing ? <WebReader resource={item.resource} api={api}
        classifications={[
          ...folders.filter((folder) => item.folderIds.includes(folder.id)).map((folder) => folder.name),
          ...tags.filter((tag) => item.tagIds.includes(tag.id)).map((tag) => tag.name),
        ]} onEdit={() => { setError(""); setEditing(true); }} /> :
      <form className="real-workspace-form" onSubmit={submit}>
        <fieldset>
          <legend>专题</legend>
          {folders.map((folder) => <label key={folder.id}><input type="checkbox" name="folder"
            value={folder.id} defaultChecked={item.folderIds.includes(folder.id)} disabled={busy} />{folder.name}</label>)}
          {folders.length === 0 && <p>还没有专题。</p>}
        </fieldset>
        <fieldset>
          <legend>标签</legend>
          {tags.map((tag) => <label key={tag.id}><input type="checkbox" name="tag"
            value={tag.id} defaultChecked={item.tagIds.includes(tag.id)} disabled={busy} />{tag.name}</label>)}
          {tags.length === 0 && <p>还没有标签。</p>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          <button type="submit" className="primary" disabled={busy}>保存分类</button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)}>返回概览</button>
        </div>
      </form>}
    </Modal>
  );
}
