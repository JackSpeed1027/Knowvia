import { useEffect, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { IconTile } from "../components/shared";
import { EmptyState, InlineNotice, LoadingBlock, StatusBadge } from "../components/WorkspaceUI";
import { AuthRequestError } from "../services/authApi";
import { resourceDetailHash } from "../services/workspaceNavigation";
import { resourceDisplayTitle, sourceHost, webContentLabel } from "./WebReader";
import { workspaceError, type LibraryApi, type Folder, type Resource, type ResourcePage, type Tag } from "../services/libraryDebugApi";

type Props = {
  api: LibraryApi;
  view: "inbox" | "resources";
  folderId?: string;
  initialTagId?: string;
  initialCursor?: string;
  folders: Folder[];
  tags: Tag[];
  revision: number;
  onCount: (count: number) => void;
  onExpired: () => void;
  onImport: () => void;
  onTagChange: (tagId: string) => void;
  onCursorChange: (cursor?: string) => void;
};

function contentTone(status?: string) {
  if (status === "failed") return "danger" as const;
  if (status === "queued" || status === "fetching") return "info" as const;
  if (status === "ready") return "success" as const;
  return "neutral" as const;
}

/** 收件箱与全部资料共享查询和行契约，但按各自任务展示状态、筛选与整理操作。 */
export function WorkspaceResources({ api, view, folderId, initialTagId, initialCursor, folders, tags, revision, onCount, onExpired, onImport, onTagChange, onCursorChange }: Props) {
  const [page, setPage] = useState<ResourcePage>();
  const [tagId, setTagId] = useState(initialTagId ?? "");
  const [cursor, setCursor] = useState(initialCursor);
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState("");
  const [reload, setReload] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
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
      else { setPage(undefined); setError(workspaceError(failure)); }
    }).finally(() => {
      if (active) setWaiting(false);
    });
    return () => { active = false; };
  }, [api, view, cursor, folderId, tagId, revision, reload, onCount, onExpired]);

  useEffect(() => {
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
    onCursorChange(next);
  }

  function showFailure(failure: unknown) {
    if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
    else setError(workspaceError(failure));
  }

  async function organize(action: () => Promise<{ body: { changedCount: number; inboxCount: number } }>, success: string, id = "") {
    setError("");
    setNotice("");
    setBusy(true);
    setBusyId(id);
    try {
      const { body } = await action();
      onCount(body.inboxCount);
      load();
      setNotice(body.changedCount ? `${success} ${body.changedCount} 项。` : "资料状态已是最新。");
    } catch (failure) {
      showFailure(failure);
    } finally {
      setBusy(false);
      setBusyId("");
    }
  }

  async function retryExtraction(item: Resource) {
    setBusy(true);
    setBusyId(item.id);
    setError("");
    try {
      await api.retryContent(item.id);
      setReload((value) => value + 1);
      setNotice("已重新加入正文提取队列。");
    } catch (failure) {
      showFailure(failure);
    } finally {
      setBusy(false);
      setBusyId("");
    }
  }

  const disabled = waiting || busy;
  const emptyTitle = tagId ? "没有符合当前标签的资料" : view === "inbox" ? "收件箱已整理完毕" : "还没有收藏资料";
  const emptyDescription = tagId ? "可以清除标签筛选，或收藏一篇新的相关资料。"
    : view === "inbox" ? "新收藏的网页会先进入这里，处理状态不会改变是否待整理。"
      : "收藏第一篇网页，开始建立个人知识库。";

  return <section className="card real-resource-list" aria-label={view === "inbox" ? "待整理资料" : "资料列表"}>
    <div className="resource-list-header">
      <div><h2>{view === "inbox" ? "待处理资料" : folderId ? "专题资料" : "资料库"}</h2>
        <p>{view === "inbox" ? "先检查处理状态，再明确完成整理。" : "打开资料查看正文、AI 阅读辅助与来源。"}</p></div>
      <label className="compact-filter">标签筛选<select value={tagId} disabled={disabled} onChange={(event) => {
        setTagId(event.target.value);
        setNotice("");
        setSelected([]);
        onTagChange(event.target.value);
      }}><option value="">全部标签</option>{tags.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </div>

    {activeSelection.length > 0 && <div className="resource-selection-bar">
      <strong>已选择 {activeSelection.length} 项</strong>
      <label>整理后移入<select value={destination} disabled={disabled} onChange={(event) => setDestination(event.target.value)}>
        <option value="">保留当前分类</option>{folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <button type="button" className="primary" disabled={disabled} onClick={() =>
        organize(() => api.completeBatch(activeSelection, destination || null), "已整理")}>批量整理</button>
      <button type="button" disabled={disabled} onClick={() => setSelected([])}>清除选择</button>
    </div>}
    {notice && <InlineNotice tone="success">{notice}</InlineNotice>}
    {error && <InlineNotice tone="danger">{error} <button type="button" onClick={() => load()}>重试</button></InlineNotice>}

    {waiting ? <LoadingBlock rows={4} label="正在加载资料" /> : page?.items.length === 0 ? <EmptyState title={emptyTitle}
      description={emptyDescription} action={tagId ? <button type="button" onClick={() => { setTagId(""); onTagChange(""); }}>清除标签筛选</button>
        : <button type="button" className="primary" onClick={onImport}>收藏网页</button>} /> : page ? <>
      <ul className="real-resource-items">
        {page.items.map((item) => {
          const pending = item.organizationStatus === "pending";
          const title = resourceDisplayTitle(item, page.contentTitles[item.id]);
          const contentStatus = page.contentStatuses[item.id];
          return <li key={item.id} className="workspace-resource-row">
            <span className="resource-select">{pending ? <input type="checkbox" aria-label={`选择 ${title}`} disabled={disabled}
              checked={activeSelection.includes(item.id)} onChange={(event) => setSelected((previous) =>
                event.target.checked ? [...previous, item.id] : previous.filter((id) => id !== item.id))} /> : null}</span>
            <a className="resource-open" href={`#${resourceDetailHash(item.id, location.hash)}`}>
              <IconTile type="网页" /><span className="real-resource-title"><strong>{title}</strong><small>{sourceHost(item.url)}</small></span>
            </a>
            <div className="resource-statuses">
              <StatusBadge tone={pending ? "warning" : "neutral"}>{pending ? "待整理" : "已整理"}</StatusBadge>
              <StatusBadge tone={contentTone(contentStatus)}>{webContentLabel(contentStatus)}</StatusBadge>
            </div>
            <div className="resource-row-actions">
              {contentStatus === "failed" && <button type="button" disabled={disabled} onClick={() => retryExtraction(item)}>
                <RotateCcw size={14} />{busyId === item.id ? "正在提交…" : "重试提取"}</button>}
              {pending ? <button type="button" className="row-primary-action" disabled={disabled}
                onClick={() => organize(() => api.complete(item.id, null), "已整理", item.id)}>
                <Check size={14} />{busyId === item.id ? "正在整理…" : "确认整理"}</button>
                : <button type="button" disabled={disabled} onClick={() => organize(() => api.returnToInbox(item.id), "已放回收件箱", item.id)}>
                  {busyId === item.id ? "正在放回…" : "放回收件箱"}</button>}
            </div>
          </li>;
        })}
      </ul>
      {!waiting && (cursor || page.nextCursor) && <div className="resource-pagination">
        {cursor && <button type="button" disabled={disabled} onClick={() => load()}>返回首屏</button>}
        {page.nextCursor && <button type="button" disabled={disabled} onClick={() => load(page.nextCursor ?? undefined)}>下一页</button>}
      </div>}
    </> : null}
  </section>;
}
