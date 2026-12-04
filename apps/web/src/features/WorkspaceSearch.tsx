import { useEffect, useState, type FormEvent } from "react";
import { AuthRequestError } from "../services/authApi";
import type { LibraryApi, SearchFilter, SearchResults } from "../services/libraryDebugApi";

/** 查询条件写入地址，刷新或从结果返回时可重新读取当前数据。 */
export function WorkspaceSearch({ api, params, onExpired }: {
  api: LibraryApi; params: string; onExpired: () => void;
}) {
  const query = new URLSearchParams(params);
  const keyword = (query.get("q") ?? "").trim();
  const requestedType = query.get("type");
  const type: SearchFilter = requestedType === "resource" || requestedType === "note" ? requestedType : "all";
  const [input, setInput] = useState(keyword.slice(0, 100));
  const [results, setResults] = useState<SearchResults>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!keyword || keyword.length > 100) return;
    const controller = new AbortController();
    api.search(keyword, type, controller.signal).then((loaded) => {
      if (!controller.signal.aborted) setResults(loaded);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else setError("暂时无法搜索，请重试。");
    });
    return () => controller.abort();
  }, [api, keyword, type, revision, onExpired]);

  function retry() {
    setError("");
    setResults(undefined);
    setRevision((previous) => previous + 1);
  }

  function go(text: string, filter: SearchFilter) {
    const next = text.trim() ? `#/search?${new URLSearchParams({ q: text.trim(), type: filter })}` : "#/search";
    if (next === location.hash && text.trim()) retry();
    else location.hash = next;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go(input, type);
  }

  return <section className="workspace-search" aria-label="搜索资料和笔记">
    <form className="workspace-search-form" role="search" onSubmit={submit}>
      <label htmlFor="workspace-keyword">关键词</label>
      <div className="workspace-search-controls">
        <input id="workspace-keyword" type="search" value={input} maxLength={100}
          placeholder="搜索标题或正文" onChange={(event) => setInput(event.target.value)} />
        <button type="submit" className="primary" disabled={!input.trim()}>搜索</button>
      </div>
    </form>
    {keyword && <div className="workspace-search-filters" aria-label="结果类型">
      {([["all", "全部"], ["resource", "资料"], ["note", "笔记"]] as const).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={value === type} onClick={() => {
          if (value !== type) go(keyword, value);
        }}>{label}</button>
      ))}
    </div>}
    {!keyword && <p className="resource-meta">可以搜索收藏的网页和已保存的笔记。</p>}
    {keyword.length > 100 && <p role="alert">请输入 100 字以内的关键词。</p>}
    {keyword && keyword.length <= 100 && !results && !error && <p role="status">正在搜索…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={retry}>重试</button></p>}
    {results && <p className="resource-meta" role="status">{results.items.length === 0 ? "没有找到匹配项。"
      : results.hasMore ? "显示前 50 条结果。可以缩小关键词或按类型筛选。" : `找到 ${results.items.length} 条结果`}</p>}
    {results && <ul className="workspace-search-results">
      {results.items.map((item) => <li key={`${item.kind}.${item.id}`}>
        <small className="resource-meta">{item.kind === "note" ? "笔记" : "网页资料"}</small>
        <h2><a href={item.kind === "note" ? `#/notes/${item.id}` : `#/resource/${item.id}?${params}`}>{item.title}</a></h2>
        <p>{item.leading}<mark>{item.match}</mark>{item.trailing}</p>
      </li>)}
    </ul>}
  </section>;
}
