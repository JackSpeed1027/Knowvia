import { useEffect, useState } from "react";
import { AuthRequestError } from "../services/authApi";
import { libraryApi, type Folder, type ResourcePage, type Result } from "../services/libraryDebugApi";

type View = "inbox" | "resources";

type Props = {
  workspaceId: string;
  folders: Folder[];
  refreshKey: number;
  onResponse: (result: Result<unknown>) => void;
  onChanged: () => void;
};

/** 使用实际列表和收件箱计数验收资料的整理生命周期。 */
export function OrganizationDebug({ workspaceId, folders, refreshKey, onResponse, onChanged }: Props) {
  const [view, setView] = useState<View>("inbox");
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<ResourcePage | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState("");
  const [loading, setLoading] = useState(true);
  const [writing, setWriting] = useState(false);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const api = libraryApi(workspaceId);
    api.resources(view, cursor)
      .then(({ body }) => {
        if (active) setPage(body);
      })
      .catch((failure: unknown) => {
        if (active) setError(errorMessage(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [workspaceId, view, cursor, refreshKey, reload]);

  const api = libraryApi(workspaceId);
  const activeSelection = page?.items
    .filter((item) => item.organizationStatus === "pending" && selected.includes(item.id))
    .map((item) => item.id) ?? [];
  const busy = loading || writing;

  function show(next: View, from?: string) {
    // 翻页或切换列表时清空选区，避免批量写入已不可见的资料。
    setLoading(true);
    setSelected([]);
    setError("");
    setView(next);
    setCursor(from);
    setReload((value) => value + 1);
  }

  async function apply<T extends { changedCount: number; inboxCount: number }>(action: () => Promise<Result<T>>) {
    setWriting(true);
    setMessage("");
    setError("");
    try {
      const response = await action();
      onResponse(response);
      if (response.body.changedCount > 0) onChanged();
      setMessage(`实际更新 ${response.body.changedCount} 项，待整理 ${response.body.inboxCount} 项。`);
      show(view);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setWriting(false);
    }
  }

  return (
    <section className="card">
      <h2>收件箱与全部资料</h2>
      <p>待整理 <strong>{page?.inboxCount ?? "–"}</strong> 项</p>
      <div className="bar">
        <button type="button" aria-pressed={view === "inbox"} disabled={writing} onClick={() => show("inbox")}>收件箱</button>
        <button type="button" aria-pressed={view === "resources"} disabled={writing} onClick={() => show("resources")}>全部资料</button>
        <button type="button" disabled={busy} onClick={() => show(view)}>刷新列表</button>
      </div>
      <p><code>GET /{view}</code> · 批量整理仅提交本页勾选的待整理资料。</p>
      <label>整理时移入专题
        <select value={destination} onChange={(event) => setDestination(event.target.value)} disabled={busy}>
          <option value="">保留当前分类</option>
          {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
        </select>
      </label>
      <button type="button" className="primary" disabled={busy || activeSelection.length === 0}
        onClick={() => apply(() => api.completeBatch(activeSelection, destination || null))}>
        批量整理（{activeSelection.length} 项）
      </button>
      {loading && <p role="status">正在读取列表…</p>}
      {!loading && page?.items.length === 0 && <p>当前没有资料。</p>}
      {!loading && page && page.items.length > 0 && (
        <ul>
          {page.items.map((item) => {
            const pending = item.organizationStatus === "pending";
            return (
              <li key={item.id}>
                {pending && (
                  <input type="checkbox" aria-label={`选择 ${item.title}`}
                    checked={activeSelection.includes(item.id)} disabled={busy}
                    onChange={(event) => setSelected(event.target.checked
                      ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />
                )}
                {" "}{item.title} · {pending ? "待整理" : "已整理"}{" "}
                {pending ? (
                  <button type="button" disabled={busy} onClick={() => apply(() => api.complete(item.id, destination || null))}>
                    {destination ? "移入专题并完成整理" : "确认整理"}
                  </button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => apply(() => api.returnToInbox(item.id))}>放回收件箱</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!loading && page?.nextCursor && (
        <button type="button" disabled={busy} onClick={() => show(view, page.nextCursor ?? undefined)}>下一页</button>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function errorMessage(failure: unknown) {
  if (failure instanceof AuthRequestError) return `HTTP ${failure.status} · 操作失败，请刷新列表或重新登录后重试。`;
  return "无法连接资料库，请检查本地服务。";
}
