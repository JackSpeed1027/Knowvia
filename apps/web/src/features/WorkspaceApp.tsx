import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, Folder, House, Inbox, Layers3, LibraryBig, NotebookPen, PanelLeft, Search, Settings, Tags } from "lucide-react";
import { Modal, Section } from "../components/shared";
import { AuthDebug } from "./AuthDebug";
import { AuthRequestError, logout, readSession, SESSION_CHANGE_KEY, type AuthSession } from "../services/authApi";
import { libraryApi, workspaceError, type LibraryApi, type Folder as FolderRecord, type Tag } from "../services/libraryDebugApi";
import { WorkspaceResources } from "./WorkspaceResources";
import { ModelSettings } from "./ModelSettings";
import { NoteSource } from "./NoteSource";
import { WorkspaceSearch } from "./WorkspaceSearch";
import { TopicQuestions } from "./TopicQuestions";

// 笔记功能和编辑器分层加载，收藏与阅读入口不承担编辑器加载开销。
const WorkspaceNotes = lazy(() => import("./WorkspaceNotes").then((module) => ({ default: module.WorkspaceNotes })));

type SessionState = { kind: "loading" } | { kind: "guest" } | { kind: "error" }
  | { kind: "ready"; session: AuthSession };


/** 正式入口只从服务端恢复会话。切换账户时卸载旧空间及其页面状态。 */
export function WorkspaceApp({ path }: { path: string }) {
  const [state, setState] = useState<SessionState>({ kind: "loading" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    readSession(controller.signal).then((session) => {
      if (!controller.signal.aborted) setState(session ? { kind: "ready", session } : { kind: "guest" });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ kind: "error" });
    });
    return () => controller.abort();
  }, [revision]);

  function recheck() {
    setState({ kind: "loading" });
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_KEY) recheck();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const signedOut = useCallback(() => {
    setState({ kind: "guest" });
    location.hash = "/auth/login";
  }, []);

  if (state.kind === "loading" || state.kind === "error") {
    return (
      <main className="auth card">
        <h1>Knowvia</h1>
        {state.kind === "loading" ? <p role="status">正在验证登录状态…</p> : (
          <>
            <p role="alert">暂时无法连接工作空间。</p>
            <button type="button" onClick={recheck}>重试</button>
            <p><a href="#/demo/home">打开演示空间</a></p>
          </>
        )}
      </main>
    );
  }

  if (state.kind === "guest") {
    const initialMode = path === "auth/register" ? "register" : "login";
    return <AuthDebug key={initialMode} initialMode={initialMode} onAuthenticated={(session) => {
      setState({ kind: "ready", session });
      if (path.startsWith("auth/")) location.hash = "/home";
    }} />;
  }

  return <WorkspaceView key={state.session.workspace.id} session={state.session} path={path} onSignedOut={signedOut} />;
}

const destinations = [
  ["home", "工作台", House],
  ["inbox", "信息收件箱", Inbox],
  ["resources", "全部资料", LibraryBig],
  ["folders", "我的专题", Folder],
  ["tags", "标签管理", Tags],
  ["notes", "笔记", NotebookPen],
  ["search", "全局搜索", Search],
  ["settings", "设置", Settings],
] as const;

function WorkspaceView({ session, path, onSignedOut }: { session: AuthSession; path: string; onSignedOut: () => void }) {
  const api = useMemo(() => libraryApi(session.workspace.id), [session.workspace.id]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [count, setCount] = useState<number>();
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [pathname, params = ""] = path.split("?", 2);
  const [page, folderId, sourceVersion, sourceParagraph, sourceNoteId] = pathname.split("/");
  const folder = page === "folders" || page === "topic" ? folders.find((entry) => entry.id === folderId) : undefined;
  const showResources = page === "inbox" || page === "resources" || Boolean(folderId && page === "folders");
  const title = page === "notes" && folderId === "in-topic" ? "专题笔记"
    : page === "topic" ? "专题问答" : page === "topic-source" ? "专题问答来源"
    : page === "source" ? "笔记来源" : page === "resource" ? "资料详情"
    : folder?.name ?? destinations.find(([id]) => id === page)?.[1] ?? "工作台";

  useEffect(() => {
    let active = true;
    Promise.all([api.folders(), api.tags()]).then(([folderList, tagList]) => {
      if (!active) return;
      setFolders(folderList.body);
      setTags(tagList.body);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onSignedOut();
      else setError(workspaceError(failure));
    });
    return () => { active = false; };
  }, [api, catalogRevision, onSignedOut]);

  useEffect(() => {
    if (showResources) return;
    let active = true;
    api.resources("inbox").then(({ body }) => {
      if (active) setCount(body.inboxCount);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onSignedOut();
      else setError(workspaceError(failure));
    });
    return () => { active = false; };
  }, [api, revision, showResources, onSignedOut]);

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await logout();
      onSignedOut();
    } catch (failure) {
      setError(workspaceError(failure));
      setSigningOut(false);
    }
  }

  return (
    <>
      {sidebar && <button type="button" className="shade" aria-label="关闭导航" onClick={() => setSidebar(false)} />}
      <aside className={sidebar ? "sidebar shown" : "sidebar"}>
        <div className="brand"><span><BookOpen size={21} /></span>Knowvia</div>
        <div className="workspace real-workspace-label"><Layers3 size={18} />{session.workspace.name}</div>
        <nav className="real-workspace-nav" aria-label="工作空间">
          {destinations.map(([id, label, Icon]) => (
            <a key={id} className={"nav " + (page === id ? "chosen" : "")} href={"#/" + id}
              aria-current={page === id ? "page" : undefined} onClick={() => setSidebar(false)}>
              <Icon size={17} />{label}{id === "inbox" && count !== undefined && <em>{count}</em>}
            </a>
          ))}
        </nav>
        <div className="bottom"><a href="#/demo/home">打开演示空间</a></div>
      </aside>
      <main className="shell">
        <div className="top">
          <button className="mobile" type="button" aria-label="打开导航" onClick={() => setSidebar(true)}><PanelLeft size={18} /></button>
          <small>私人工作空间</small>
          <div className="tools real-account">
            <span>{session.account.email}</span>
            <button type="button" disabled={signingOut} onClick={signOut}>退出登录</button>
          </div>
        </div>
        <div className="content real-workspace">
          <header>
            <h1>{title}</h1>
            {!["settings", "notes", "source", "search", "resource", "topic", "topic-source"].includes(page) &&
              <button type="button" className="primary" onClick={() => { setNotice(""); setImporting(true); }}>收藏网页</button>}
          </header>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error} <button type="button" onClick={() => {
            setError("");
            setRevision((value) => value + 1);
            setCatalogRevision((value) => value + 1);
          }}>重试</button></p>}
          {page === "settings" ? <ModelSettings onExpired={onSignedOut} />
            : page === "search" ? <WorkspaceSearch key={params} api={api} params={params} onExpired={onSignedOut} />
            : page === "topic" && folderId ? <TopicQuestions key={path} api={api} folderId={folderId}
              folderName={folder?.name} focusedTurnId={sourceVersion} onExpired={onSignedOut} />
            : page === "topic-source" ? <NoteSource key={path} api={api} topicId={folderId}
              resourceId={sourceVersion ?? ""} version={sourceParagraph} paragraph={Number(sourceNoteId)} />
            : page === "resource" ? <NoteSource key={path} api={api} resourceId={folderId ?? ""}
              searchHref={params ? `#/search?${params}` : "#/search"} />
            : page === "notes" ? <Suspense fallback={<p role="status">正在打开笔记…</p>}>
              <WorkspaceNotes api={api.notes} workspaceId={session.workspace.id} noteId={folderId}
                questionResourceId={folderId === "from-question" ? sourceVersion : undefined}
                questionFolderId={folderId === "from-topic" ? sourceVersion : undefined}
                questionTurnId={sourceParagraph} folderId={folderId === "in-topic" ? sourceVersion : undefined} />
            </Suspense>
            : page === "source" ? <NoteSource key={path} api={api} resourceId={folderId ?? ""} version={sourceVersion ?? ""}
              paragraph={Number(sourceParagraph)} noteId={sourceNoteId} />
            : page === "question" ? <NoteSource key={path} api={api} resourceId={folderId ?? ""} questionId={sourceVersion} />
            : showResources ? (
            <>
            {page === "folders" && folder && <section className="topic-overview" aria-label="专题导航">
              <nav aria-label="专题位置">
                <a href="#/folders">我的专题</a>
                {folderAncestors(folder, folders).map((parent) => <span key={parent.id}> / <a href={`#/folders/${parent.id}`}>{parent.name}</a></span>)}
                <span aria-current="page"> / {folder.name}</span>
              </nav>
              <TopicActions id={folder.id} />
              {folders.some((entry) => entry.parentId === folder.id) && <div className="topic-subfolders">
                <span className="resource-meta">子专题</span>
                {folders.filter((entry) => entry.parentId === folder.id).map((child) =>
                  <a key={child.id} href={`#/folders/${child.id}`}>{child.name}</a>)}
              </div>}
            </section>}
            <WorkspaceResources key={path} api={api} view={page === "inbox" ? "inbox" : "resources"}
              folderId={page === "folders" ? folderId : undefined}
              initialTagId={page === "resources" ? folderId : undefined} folders={folders} tags={tags} revision={revision}
              onCount={setCount} onExpired={onSignedOut} />
            </>
          ) : page === "folders" ? (
            <Catalog key="folders" kind="folders" api={api} folders={folders} tags={tags}
              onFolder={(created) => setFolders((previous) => [...previous, created])}
              onTag={(created) => setTags((previous) => [...previous, created])} />
          ) : page === "tags" ? (
            <Catalog key="tags" kind="tags" api={api} folders={folders} tags={tags}
              onFolder={(created) => setFolders((previous) => [...previous, created])}
              onTag={(created) => setTags((previous) => [...previous, created])} />
          ) : (
            <div className="real-workspace-grid">
              <Section title="信息收件箱">
                <p>{count === undefined ? "正在读取待整理数量。" : `${count} 项资料待整理。`}</p>
                <a href="#/inbox">打开收件箱</a>
              </Section>
              <Section title="全部资料"><a href="#/resources">查看已收藏资料</a></Section>
              <Section title="我的专题"><a href="#/folders">浏览与创建专题</a></Section>
            </div>
          )}
        </div>
      </main>
      {importing && <BookmarkDialog api={api} folders={folders} currentFolderId={folder?.id}
        onClose={() => setImporting(false)} onSaved={(message) => {
          setNotice(message);
          setRevision((value) => value + 1);
          setImporting(false);
        }} />}
    </>
  );
}

/** 目录和专题详情共享同一个问答入口。 */
function TopicActions({ id }: { id: string }) {
  return <div className="topic-actions">
    <a className="note-action topic-question-link" href={`#/topic/${id}`}>专题问答</a>
    <a className="note-action" href={`#/notes/in-topic/${id}`}>专题笔记</a>
  </div>;
}

function folderAncestors(folder: FolderRecord, folders: FolderRecord[]) {
  const ancestors: FolderRecord[] = [];
  const seen = new Set([folder.id]);
  let parentId = folder.parentId;
  // 历史记录有缺失或循环时，仍能返回已知的专题层级。
  while (parentId && !seen.has(parentId)) {
    const parent = folders.find((item) => item.id === parentId);
    if (!parent) break;
    seen.add(parentId);
    ancestors.unshift(parent);
    parentId = parent.parentId;
  }
  return ancestors;
}

function Catalog({ kind, api, folders, tags, onFolder, onTag }: {
  kind: "folders" | "tags";
  api: LibraryApi;
  folders: FolderRecord[];
  tags: Tag[];
  onFolder: (folder: FolderRecord) => void;
  onTag: (tag: Tag) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const showFolders = kind === "folders";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get("name") ?? "").trim();
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (showFolders) onFolder((await api.addFolder(name, String(fields.get("parent") ?? "") || null)).body);
      else onTag((await api.addTag(name)).body);
      form.reset();
      setNotice(`${showFolders ? "专题" : "标签"}已创建。`);
    } catch (failure) {
      setError(workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={showFolders ? "专题" : "标签"}>
      <form className="real-workspace-form" onSubmit={submit}>
        <label>{showFolders ? "专题名称" : "标签名称"}<input name="name" required maxLength={120} disabled={busy} /></label>
        {showFolders && (
          <label>父专题<select name="parent" disabled={busy}>
            <option value="">根专题</option>
            {folders.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
        )}
        <button className="primary" disabled={busy}>{showFolders ? "创建专题" : "创建标签"}</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {showFolders ? (
        folders.length ? <ul className="topic-catalog">{folders.map((item) => (
          <li key={item.id}>
            <h3><a href={`#/folders/${item.id}`}><Folder size={17} aria-hidden />{item.name}</a></h3>
            {item.parentId && <p className="resource-meta">上级专题 · {folders.find((entry) => entry.id === item.parentId)?.name}</p>}
            <TopicActions id={item.id} />
          </li>
        ))}</ul> : <p>还没有专题。创建专题后，可以归拢网页并使用专题问答。</p>
      ) : tags.length ? <ul>{tags.map((item) => (
        <li key={item.id}><a href={"#/resources/" + item.id}>{item.name}</a></li>
      ))}</ul> : <p>还没有标签。</p>}
    </Section>
  );
}

function BookmarkDialog({ api, folders, currentFolderId, onClose, onSaved }: {
  api: LibraryApi;
  folders: FolderRecord[];
  currentFolderId?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const destination = String(fields.get("folder") ?? "");
    setBusy(true);
    setError("");
    try {
      const { body: saved } = await api.save(String(fields.get("url")), String(fields.get("title")));
      if (destination) {
        try {
          // 收藏和归类是两步。归类失败时仍报告已保存的资料，避免误报整个请求失败。
          const { body: item } = await api.detail(saved.resource.id);
          if (!item.folderIds.includes(destination)) {
            await api.classify(item.resource, "folderIds", [...item.folderIds, destination]);
          }
        } catch {
          onSaved("链接已保存在资料库，专题归类失败，可从资料详情重试。");
          return;
        }
      }
      onSaved(saved.reused ? "该链接已收藏，已保留原资料。" : "已收藏到收件箱。");
    } catch (failure) {
      setError(workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="收藏网页" close={onClose}>
      <form className="real-workspace-form" onSubmit={submit}>
        <p className="form-introduction">支持网页和 B 站视频。收藏 B 站视频会自动准备转录，并将文本发送给你配置的模型生成摘要。</p>
        <label>网页或 B 站链接<input name="url" type="url" required disabled={busy} placeholder="粘贴网页、BV 视频链接或 b23.tv 短链" /></label>
        <label>标题（可选）<input name="title" maxLength={300} disabled={busy} /></label>
        <label>专题<select name="folder" defaultValue={currentFolderId ?? ""} disabled={busy}>
          <option value="">暂不归类</option>
          {folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "正在收藏…" : "收藏"}</button>
      </form>
    </Modal>
  );
}
