import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthRequestError } from "../services/authApi";
import type { DiscussionApi, DiscussionCapability, DiscussionComment, DiscussionPreparation, DiscussionSnapshot } from "../services/discussionApi";
import "./resourceDiscussion.css";

const coverage = { unknown: "未知范围", partial: "部分覆盖", complete: "声明完整覆盖" };
const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const exclusionLabels: Record<string, string> = {
  no_readable_text: "空白或纯表情", corrupted: "明显乱码", obvious_ad: "明显广告",
  duplicate: "同讨论串重复", near_duplicate: "同讨论串近似重复",
};

/** 展开后才读取评论快照，正文阅读与评论接口互不等待。 */
export function ResourceDiscussion({ api, resourceId }: { api: DiscussionApi; resourceId: string }) {
  const [opened, setOpened] = useState(false);
  return <details className="resource-discussion" onToggle={(event) => {
    if (event.currentTarget.open) setOpened(true);
  }}>
    <summary>社区讨论</summary>
    {opened && <DiscussionContent key={resourceId} api={api} resourceId={resourceId} />}
  </details>;
}

function DiscussionContent({ api, resourceId }: { api: DiscussionApi; resourceId: string }) {
  const [snapshots, setSnapshots] = useState<DiscussionSnapshot[]>([]);
  const [selected, setSelected] = useState<DiscussionSnapshot>();
  const [next, setNext] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [file, setFile] = useState<File>();
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [notice, setNotice] = useState("");
  const [capability, setCapability] = useState<DiscussionCapability>();
  const [capabilityError, setCapabilityError] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [capabilityRevision, setCapabilityRevision] = useState(0);
  const submitting = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    api.capability(resourceId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setCapability(value);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setCapabilityError(readError(failure));
    });
    return () => controller.abort();
  }, [api, resourceId, capabilityRevision]);

  useEffect(() => {
    const controller = new AbortController();
    api.snapshots(resourceId, undefined, controller.signal).then((page) => {
      if (controller.signal.aborted) return;
      setSnapshots(page.items);
      setNext(page.nextCursor);
      setSelected((previous) => previous ?? page.items[0]);
      setReady(true);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setLoadError(readError(failure));
    });
    return () => controller.abort();
  }, [api, resourceId, revision]);

  async function loadOlder() {
    if (!next || loading) return;
    setLoading(true);
    setLoadError("");
    try {
      const page = await api.snapshots(resourceId, next);
      setSnapshots((previous) => [...previous, ...page.items.filter((item) => !previous.some(({ id }) => id === item.id))]);
      setNext(page.nextCursor);
    } catch (failure) {
      setLoadError(readError(failure));
    } finally {
      setLoading(false);
    }
  }

  async function importFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || submitting.current) return;
    submitting.current = true;
    setImporting(true);
    setImportError("");
    setNotice("");
    try {
      const { snapshot, reused } = await api.importSnapshot(resourceId, file);
      // 保留服务器返回的历史快照选中项，即使它不在最近一页。
      setSelected(snapshot);
      setFile(undefined);
      if (fileInput.current) fileInput.current.value = "";
      setNotice(reused ? "已打开相同内容的快照。" : `已导入 ${snapshot.commentCount} 条评论和回复。`);
      setLoadError("");
      setRevision((previous) => previous + 1);
    } catch (failure) {
      setImportError(importMessage(failure));
    } finally {
      submitting.current = false;
      setImporting(false);
    }
  }

  async function fetchSnapshot() {
    if (submitting.current || !capability?.available) return;
    submitting.current = true;
    setFetching(true);
    setFetchError("");
    setNotice("");
    try {
      const { snapshot, reused, more, skipped } = await api.fetchSnapshot(resourceId);
      if (!snapshot) {
        setNotice(skipped || more ? "本次读取的第一页没有可保存的评论。" : "公开接口未返回评论。");
        return;
      }
      // 自动获取经服务端落库并完成本地预览，复用现有列表、分页和历史选择。
      setSelected(snapshot);
      setLoadError("");
      setRevision((previous) => previous + 1);
      const message = reused ? "已打开相同内容的快照。" : `已获取 ${snapshot.commentCount} 条公开评论。`;
      setNotice(message + (more ? "本次仅获取第一页。" : "") + (skipped ? `有 ${skipped} 条空白或过长评论未入库。` : ""));
    } catch (failure) {
      const status = failure instanceof AuthRequestError ? failure.status : 0;
      setFetchError(status === 429 ? "GitHub 公开接口暂时限流，请稍后再试。"
        : status === 404 ? "该 Issue 暂无法通过公开接口读取，可以打开原网页确认。"
          : status === 504 ? "读取 GitHub 评论超时，可以重试。" : readError(failure));
    } finally {
      submitting.current = false;
      setFetching(false);
    }
  }

  const choices = selected && !snapshots.some(({ id }) => id === selected.id) ? [selected, ...snapshots] : snapshots;
  return <div className="discussion-content">
    <p className="resource-meta">评论和回复反映社区观点。</p>
    {capability?.available && <div className="discussion-toolbar">
      <button className="primary" type="button" disabled={fetching || importing} onClick={() => void fetchSnapshot()}>
        {fetching ? "正在获取评论…" : "获取公开评论"}
      </button>
      <span className="resource-meta">从 GitHub 读取第一页，最多 50 条，并生成本地清洗预览。</span>
    </div>}
    {capability?.source === "bilibili_unavailable" && <p className="resource-meta">该 B 站链接暂无已接入的评论接口，可打开原站查看讨论。</p>}
    {capability?.source === "unsupported" && <p className="resource-meta">这个来源暂无自动获取接口，可导入你有权使用的评论快照。</p>}
    {capabilityError && <p role="alert">{capabilityError} <button type="button" onClick={() => {
      setCapabilityError("");
      setCapabilityRevision((previous) => previous + 1);
    }}>重试检查来源</button></p>}
    {fetchError && <p role="alert">{fetchError}</p>}
    <form className="discussion-toolbar" onSubmit={importFile}>
      <label>评论快照 JSON
        <input ref={fileInput} type="file" accept=".json,application/json" disabled={importing || fetching} onChange={(event) => {
          setFile(event.currentTarget.files?.[0]);
          setImportError("");
          setNotice("");
        }} />
      </label>
      <button type="submit" disabled={!file || importing || fetching}>{importing ? "正在导入…" : "导入评论快照"}</button>
    </form>
    <details className="discussion-example">
      <summary>查看 JSON 格式</summary>
      <pre>{JSON.stringify({ source: "示例论坛", coverage: "partial", comments: [
        { id: "c1", text: "原始评论" }, { id: "c2", parentId: "c1", text: "回复" },
      ] }, null, 2)}</pre>
      <p className="resource-meta">最多 2 MiB、2,000 条评论和回复。</p>
    </details>
    {notice && <p role="status">{notice}</p>}
    {importError && <p role="alert">{importError}</p>}
    {!ready && !loadError && <p role="status">正在读取快照…</p>}
    {loadError && <p role="alert">{loadError} <button type="button" onClick={() => {
      setLoadError("");
      setRevision((previous) => previous + 1);
    }}>重试读取</button></p>}
    {ready && choices.length === 0 && <p className="resource-meta">这条资料还没有评论快照。</p>}
    {choices.length > 0 && <div className="discussion-toolbar">
      <label>讨论快照
        <select value={selected?.id ?? ""} onChange={(event) => setSelected(choices.find(({ id }) => id === event.target.value))}>
          {choices.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>
            {snapshot.source} · {date.format(new Date(snapshot.importedAt))} · {snapshot.commentCount} 条
          </option>)}
        </select>
      </label>
      {next && <button type="button" disabled={loading} onClick={() => void loadOlder()}>
        {loading ? "正在读取…" : "加载更早的快照"}
      </button>}
    </div>}
    {selected && <SnapshotComments key={`${selected.id}.${revision}`} api={api} resourceId={resourceId} snapshot={selected} />}
  </div>;
}

function SnapshotComments({ api, resourceId, snapshot }: {
  api: DiscussionApi; resourceId: string; snapshot: DiscussionSnapshot;
}) {
  const [comments, setComments] = useState<DiscussionComment[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState({ after: 0 });
  const [report, setReport] = useState<DiscussionPreparation>();
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const preparing = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    api.preparation(resourceId, snapshot.id, controller.signal).then(({ report: saved }) => {
      if (!controller.signal.aborted && saved) setReport(saved);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setPreviewError(readError(failure));
    });
    return () => controller.abort();
  }, [api, resourceId, snapshot.id]);

  async function prepare() {
    if (preparing.current) return;
    preparing.current = true;
    setPreviewing(true);
    setPreviewError("");
    try {
      const { report: result } = await api.prepare(resourceId, snapshot.id);
      setReport(result);
    } catch (failure) {
      setPreviewError(readError(failure));
    } finally {
      preparing.current = false;
      setPreviewing(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    api.comments(resourceId, snapshot.id, cursor.after, controller.signal).then((page) => {
      if (controller.signal.aborted) return;
      setComments((previous) => cursor.after === 0 ? page.items : [...previous, ...page.items]);
      setNext(page.nextCursor);
      setLoading(false);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      setError(readError(failure));
      setLoading(false);
    });
    return () => controller.abort();
  }, [api, cursor, resourceId, snapshot.id]);

  function readPage(after: number) {
    setError("");
    setLoading(true);
    setCursor({ after });
  }

  const excluded = new Map(report?.exclusions.map((item) => [item.commentId, item.reason]));
  const counts = new Map<string, number>();
  for (const reason of excluded.values()) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return <section aria-label="快照原始评论">
    <p className="resource-meta">快照共 {snapshot.commentCount} 条评论和回复 · {coverage[snapshot.coverage]}</p>
    <section className="discussion-preparation" aria-label="清洗与用量预估">
      {!report && <button type="button" disabled={previewing} onClick={() => void prepare()}>
        {previewing ? "正在计算…" : "预览清洗与用量"}
      </button>}
      {previewError && !report && <p role="alert">{previewError}</p>}
      {report && <div role="status">
        <p><strong>清洗后保留 {report.eligible} / {report.total} 条</strong>，其中回复 {report.eligibleReplies} / {report.replies} 条。</p>
        {counts.size > 0 && <p>排除原因 · {[...counts].map(([reason, count]) =>
          `${exclusionLabels[reason] ?? "规则标记"} ${count} 条`).join("、")}</p>}
        {report.eligible > 0
          ? <p>全部保留材料估算 {report.estimate.lowerTokens.toLocaleString()}–{report.estimate.upperTokens.toLocaleString()} Token。</p>
          : <p>没有可用于分析的评论材料。</p>}
        <p className="resource-meta">本地估算包含正文和引用标识。正式分析预算取决于选区、模型及实际调用计划。</p>
      </div>}
    </section>
    <ul className="discussion-comments">
      {comments.map((comment) => <li key={comment.position}>
        <div className="discussion-comment-meta">
          <strong>{comment.author ?? "未提供作者"}</strong>
          <span className="resource-meta">评论 {comment.id}{comment.parentId && ` · 回复 ${comment.parentId}`}</span>
          {excluded.has(comment.id) && <span className="resource-meta">
            清洗排除 · {exclusionLabels[excluded.get(comment.id)!] ?? "规则标记"}
          </span>}
        </div>
        <p>{comment.text}</p>
        {comment.url && <a href={comment.url} target="_blank" rel="noreferrer">查看原评论 ↗</a>}
      </li>)}
    </ul>
    {error ? <p role="alert">{error} <button type="button" onClick={() => readPage(cursor.after)}>重试评论</button></p>
      : (loading || comments.length === 0) ? <p role="status">正在读取评论…</p>
        : next !== null && <button type="button" onClick={() => readPage(next)}>加载更多评论</button>}
  </section>;
}

function readError(failure: unknown) {
  return failure instanceof AuthRequestError && failure.status === 401 ? "登录状态已失效，请重新登录。"
    : "暂时无法读取社区讨论，请重试。";
}

function importMessage(failure: unknown) {
  if (failure instanceof SyntaxError) return "请选择有效的 JSON 文件。";
  if (failure instanceof AuthRequestError) {
    if (failure.status === 413) return "文件超过 2 MiB，请拆成较小的快照后重试。";
    if (failure.status === 400) return "快照未通过校验，请检查必填项、评论 ID、回复关系和条数。";
    if (failure.status === 401) return "登录状态已失效，请重新登录。";
    if (failure.status === 404) return "资料暂不可用，请返回列表后重新打开。";
  }
  return "暂时无法确认导入结果，可选择同一文件重试。";
}
