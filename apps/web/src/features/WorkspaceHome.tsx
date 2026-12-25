import { useEffect, useState } from "react";
import { ArrowRight, Folder as FolderIcon, Inbox, LibraryBig, NotebookPen, Plus } from "lucide-react";
import { IconTile } from "../components/shared";
import { EmptyState, LoadingBlock, StatusBadge } from "../components/WorkspaceUI";
import { AuthRequestError } from "../services/authApi";
import type { Folder, LibraryApi, ResourcePage } from "../services/libraryDebugApi";
import type { NoteSummary } from "../services/noteApi";
import { resourceDetailHash } from "../services/workspaceNavigation";
import { resourceDisplayTitle, sourceHost, webContentLabel } from "./WebReader";

const noteDate = new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function statusTone(status?: string) {
  if (status === "failed") return "danger" as const;
  if (status === "queued" || status === "fetching") return "info" as const;
  if (status === "ready") return "success" as const;
  return "neutral" as const;
}

/** 工作台只汇总现有正式接口，未持久化的阅读进度或 Agent 任务不做模拟展示。 */
export function WorkspaceHome({ api, folders, onImport, onExpired, onCount, workspaceRevision }: {
  api: LibraryApi;
  folders: Folder[];
  onImport: () => void;
  onExpired: () => void;
  onCount: (count: number) => void;
  workspaceRevision: number;
}) {
  const [data, setData] = useState<{ resources: ResourcePage; notes: NoteSummary[] }>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([api.resources("resources"), api.notes.list()]).then(([resources, notes]) => {
      if (!active) return;
      setData({ resources: resources.body, notes });
      onCount(resources.body.inboxCount);
      setError(false);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else setError(true);
    });
    return () => { active = false; };
  }, [api, onCount, onExpired, revision, workspaceRevision]);
  if (error) return <EmptyState title="暂时无法读取工作台" description="资料仍然保存在工作空间中，可以重新加载。" action={
    <button type="button" onClick={() => { setError(false); setRevision((value) => value + 1); }}>重新加载</button>
  } />;
  if (!data) return <LoadingBlock rows={4} label="正在读取工作台" />;

  const resources = data.resources.items.slice(0, 5);
  const notes = data.notes.slice(0, 5);
  const emptyWorkspace = data.resources.items.length === 0 && data.notes.length === 0;

  return <div className="workspace-home">
    <section className="home-start">
      <div>
        <span className="workspace-eyebrow">个人知识工作空间</span>
        <h2>{emptyWorkspace ? "从第一篇资料开始" : "继续整理你的知识"}</h2>
        <p>{emptyWorkspace ? "收藏网页后，Knowvia 会提取正文，帮助你阅读、提问并整理成笔记。"
          : data.resources.inboxCount > 0 ? `${data.resources.inboxCount} 项资料等待整理，也可以先回到最近的内容。`
            : "收件箱已整理完毕，可以继续阅读或完善最近的笔记。"}</p>
      </div>
      <div className="home-start-actions">
        <button type="button" className="primary" onClick={onImport}><Plus size={16} />收藏网页</button>
        {data.resources.inboxCount > 0 && <a className="button-like" href="#/inbox">处理收件箱<ArrowRight size={15} /></a>}
      </div>
    </section>

    <nav className="home-summary" aria-label="工作空间概览">
      <a href="#/inbox"><Inbox size={18} /><span>待整理</span><strong>{data.resources.inboxCount}</strong></a>
      <a href="#/resources"><LibraryBig size={18} /><span>全部资料</span><strong>{data.resources.items.length}{data.resources.nextCursor ? "+" : ""}</strong></a>
      <a href="#/notes"><NotebookPen size={18} /><span>正式笔记</span><strong>{data.notes.length}</strong></a>
      <a href="#/folders"><FolderIcon size={18} /><span>我的专题</span><strong>{folders.length}</strong></a>
    </nav>

    {emptyWorkspace ? <section className="home-onboarding">
      {[
        ["01", "收藏资料", "先保存网页链接，稍后也能继续整理。"],
        ["02", "阅读与提问", "正文就绪后，通过 AI 梗概和原文定位快速理解。"],
        ["03", "沉淀为笔记", "把摘录和回答整理为可长期保存的 Markdown 笔记。"],
      ].map(([number, title, description]) => <article key={number}>
        <span>{number}</span><h3>{title}</h3><p>{description}</p>
      </article>)}
    </section> : <div className="home-content-grid">
      <section className="home-section home-recent-resources">
        <header><h2>最近收藏</h2><a href="#/resources">查看全部<ArrowRight size={14} /></a></header>
        {resources.length === 0 ? <p>还没有收藏资料。</p> : <ul>
          {resources.map((item) => {
            const title = resourceDisplayTitle(item, data.resources.contentTitles[item.id]);
            const status = data.resources.contentStatuses[item.id];
            return <li key={item.id}>
              <a href={`#${resourceDetailHash(item.id, "#/home")}`}>
                <IconTile type="网页" />
                <span><strong>{title}</strong><small>{sourceHost(item.url)}</small></span>
              </a>
              <StatusBadge tone={statusTone(status)}>{webContentLabel(status)}</StatusBadge>
            </li>;
          })}
        </ul>}
      </section>

      <section className="home-section">
        <header><h2>最近笔记</h2><a href="#/notes">查看全部<ArrowRight size={14} /></a></header>
        {notes.length === 0 ? <div className="home-section-empty"><p>还没有正式笔记。</p><a href="#/notes/new">新建笔记</a></div> : <ul className="home-note-list">
          {notes.map((note) => <li key={note.id}><a href={`#/notes/${note.id}`}>{note.title}</a>
            <time dateTime={note.updatedAt}>{noteDate.format(new Date(note.updatedAt))}</time></li>)}
        </ul>}
      </section>

      <section className="home-section home-topics">
        <header><h2>我的专题</h2><a href="#/folders">管理专题<ArrowRight size={14} /></a></header>
        {folders.length === 0 ? <p>创建专题，把相关资料、问答和笔记放在一起。</p> : <div>
          {folders.slice(0, 6).map((folder) => <a key={folder.id} href={`#/folders/${folder.id}`}><FolderIcon size={15} />{folder.name}</a>)}
        </div>}
      </section>
    </div>}
  </div>;
}
