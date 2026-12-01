import { useEffect, useState, type FormEvent } from "react";
import { OrganizationDebug } from "./OrganizationDebug";
import { AuthRequestError, readSession, type AuthSession } from "../services/authApi";
import { libraryApi, type Folder, type Resource, type Result, type Tag } from "../services/libraryDebugApi";

export function LibraryDebug() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    readSession(abort.signal)
      .then(setSession)
      .catch(() => {
        if (!abort.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, []);

  if (session) return <LibraryActions session={session} />;
  return (
    <main className="auth card">
      <h1>资料库调试</h1>
      {loading ? <p role="status">正在读取会话…</p> : (
        <>
          {error && <p role="alert">无法读取会话，请检查 Java 后端和 Vite 代理。</p>}
          <a href="#/auth-debug">打开真实账户登录</a>
        </>
      )}
    </main>
  );
}

function LibraryActions({ session }: { session: AuthSession }) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [resource, setResource] = useState<Resource | null>(null);
  const [result, setResult] = useState<Result<unknown> | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const api = libraryApi(session.workspace.id);

  useEffect(() => {
    let active = true;
    const api = libraryApi(session.workspace.id);
    Promise.all([api.folders(), api.tags()])
      .then(([folderResult, tagResult]) => {
        if (!active) return;
        setFolders(folderResult.body);
        setTags(tagResult.body);
      })
      .catch((failure: unknown) => {
        if (active) setError(explainError(failure));
      });
    return () => { active = false; };
  }, [session.workspace.id]);

  async function perform<T>(operation: () => Promise<Result<T>>, update: (value: T) => void) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await operation();
      update(response.body);
      setResult(response);
    } catch (failure) {
      setError(explainError(failure));
    } finally {
      setBusy(false);
    }
  }

  function form(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return new FormData(event.currentTarget);
  }

  return (
    <main className="library-debug">
      <h1>资料库调试</h1>
      <p>{session.account.email} · {session.workspace.name}</p>
      <p><a href="#/auth-debug">账户与退出</a></p>
      <div className="library-debug-grid">
        <section className="card">
          <h2>专题</h2>
          <p><code>GET /folders · POST /folders</code></p>
          <form onSubmit={(event) => {
            const fields = form(event);
            void perform(() => api.addFolder(String(fields.get("name")), String(fields.get("parent") || "") || null),
              (folder) => setFolders((old) => [...old, folder]));
          }}>
            <label>专题名称<input name="name" required maxLength={120} disabled={busy} /></label>
            <label>父专题
              <select name="parent" disabled={busy}>
                <option value="">根专题</option>
                {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </label>
            <button className="primary" disabled={busy}>创建专题</button>
          </form>
          <button type="button" disabled={busy} onClick={() => perform(api.folders, setFolders)}>读取专题</button>
          <p>{folders.length ? folders.map((item) => item.name).join("、") : "尚无专题"}</p>
        </section>
        <section className="card">
          <h2>标签</h2>
          <p><code>GET /tags · POST /tags</code></p>
          <form onSubmit={(event) => {
            const fields = form(event);
            void perform(() => api.addTag(String(fields.get("name"))), (tag) => setTags((old) => [...old, tag]));
          }}>
            <label>标签名称<input name="name" required maxLength={120} disabled={busy} /></label>
            <button className="primary" disabled={busy}>创建标签</button>
          </form>
          <button type="button" disabled={busy} onClick={() => perform(api.tags, setTags)}>读取标签</button>
          <p>{tags.length ? tags.map((item) => item.name).join("、") : "尚无标签"}</p>
        </section>
        <section className="card">
          <h2>收藏网页</h2>
          <p><code>POST /resources</code></p>
          <form onSubmit={(event) => {
            const fields = form(event);
            void perform(() => api.save(String(fields.get("url")), String(fields.get("title"))),
              (saved) => {
                setResource(saved.resource);
                setRefreshKey((value) => value + 1);
              });
          }}>
            <label>网页链接<input name="url" type="url" required placeholder="https://example.test/article" disabled={busy} /></label>
            <label>标题（可选）<input name="title" maxLength={300} disabled={busy} /></label>
            <button className="primary" disabled={busy}>收藏网页</button>{" "}
            <button type="button" disabled={busy} onClick={() => {
              // 内置示例每个账号用同一链接，便于连续点击验证去重。
              void perform(() => api.save("https://example.test/knowvia-demo", "Knowvia 示例"),
                (saved) => {
                setResource(saved.resource);
                setRefreshKey((value) => value + 1);
              });
            }}>收藏示例</button>
          </form>
        </section>
        <section className="card">
          <h2>资料归类</h2>
          <p><code>PATCH /resources/{"{resourceId}"}/classification</code></p>
          {resource ? <p>{resource.title} · 版本 {resource.version}</p> : <p>先收藏网页以获取资料。</p>}
          <form onSubmit={(event) => {
            const fields = form(event);
            if (!resource) return;
            const submitter = (event.nativeEvent as SubmitEvent).submitter;
            const field = submitter instanceof HTMLButtonElement && submitter.value === "tagIds" ? "tagIds" : "folderIds";
            const id = String(fields.get(field) || "");
            // 更新当前选择的一类关系，另一类不随请求提交。
            void perform(() => api.classify(resource, field, id ? [id] : []), (value) => setResource(value.resource));
          }}>
            <label>替换专题
              <select name="folderIds" disabled={busy || !resource}>
                <option value="">清空专题</option>
                {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </label>
            <button name="field" value="folderIds" disabled={busy || !resource}>应用专题</button>
            <label>替换标签
              <select name="tagIds" disabled={busy || !resource}>
                <option value="">清空标签</option>
                {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
              </select>
            </label>
            <button name="field" value="tagIds" disabled={busy || !resource}>应用标签</button>
          </form>
        </section>
      </div>
      <OrganizationDebug workspaceId={session.workspace.id} folders={folders} refreshKey={refreshKey}
        onResponse={setResult} onChanged={() => setResource(null)} />
      <section className="card">
        <h2>最近一次接口响应</h2>
        {busy && <p role="status">正在发送请求…</p>}
        {error && <p role="alert">{error}</p>}
        {result && (
          <>
            <p role="status">HTTP {result.status} · <code>{result.operation}</code></p>
            <pre>{JSON.stringify(result.body, null, 2)}</pre>
          </>
        )}
        {!busy && !error && !result && <p>点上方按钮查看状态码和响应内容。</p>}
      </section>
    </main>
  );
}

function explainError(error: unknown) {
  if (!(error instanceof AuthRequestError)) return "无法连接接口，请检查本地服务。";
  const messages: Record<number, string> = {
    400: "输入有误，请检查名称、链接或关联选项。",
    401: "会话已失效，请返回账户调试页重新登录。",
    403: "请求校验失败，请检查会话后重试。",
    404: "空间、资料或关联不可访问。",
    409: "名称重复或资料版本已变更。若在归类时遇到此问题，请重新收藏相同链接以读取当前版本。",
  };
  return `HTTP ${error.status} · ${messages[error.status] ?? "请检查本地服务日志。"}`;
}
