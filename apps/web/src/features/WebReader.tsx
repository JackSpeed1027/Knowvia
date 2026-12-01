import { useEffect, useRef, useState } from "react";
import { workspaceError, type LibraryApi, type Resource, type WebContent } from "../services/libraryDebugApi";
import { ReadingAssistancePanel } from "./ReadingAssistancePanel";

const labels: Record<string, string> = {
  not_started: "尚未提取",
  queued: "等待提取",
  fetching: "正在提取",
  ready: "正文已就绪",
  failed: "提取失败",
  needs_refresh: "待重新提取",
  metadata_ready: "网页信息已就绪",
};

const failures: Record<string, string> = {
  blocked_address: "此地址无法作为公开网页提取。",
  unsupported_type: "来源返回的内容格式暂不支持。",
  redirect_limit: "来源跳转次数过多或跳转无效。",
  too_large: "网页超过提取大小限制。",
  http_error: "原网站暂未返回可读取的正文。",
  no_text: "未找到可读取的正文，页面可能需要登录或在浏览器执行脚本。",
  network: "连接网页时出现网络错误或超时。",
};

export function webContentLabel(status = "not_started") {
  return labels[status] ?? labels.not_started;
}

export function sourceHost(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return "网页";
  }
}

/** 旧收藏用规范 URL 生成默认标题，展示时可用来源标题替换这个占位。 */
export function resourceDisplayTitle(resource: Resource, extracted?: string | null) {
  try {
    const normalized = new URL(resource.url);
    normalized.hash = "";
    if (resource.title === resource.url || resource.title === normalized.href.slice(0, 300)) {
      return extracted || normalized.hostname;
    }
  } catch {
    return extracted || resource.title;
  }
  return resource.title || extracted || sourceHost(resource.url);
}

/** 只渲染服务端提取的纯文本。关闭资料详情时取消后续轮询。 */
export function WebReader({ api, resource, classifications, onEdit }: {
  api: LibraryApi;
  resource: Resource;
  classifications: string[];
  onEdit: () => void;
}) {
  const resourceId = resource.id;
  const [content, setContent] = useState<WebContent>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [reading, setReading] = useState(false);
  const [target, setTarget] = useState<number | null>(null);
  const readerTitle = useRef<HTMLHeadingElement>(null);
  const overviewTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.content(resourceId);
        if (!active) return;
        setContent(body);
        setError("");
        if (body.status === "queued" || body.status === "fetching") timer = setTimeout(read, 2000);
      } catch (failure) {
        if (active) setError(workspaceError(failure));
      }
    }
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, resourceId, refresh]);

  async function retry() {
    setBusy(true);
    setError("");
    try {
      const { body } = await api.retryContent(resourceId);
      setContent(body);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  const title = resourceDisplayTitle(resource, content?.title);
  const isArticle = content?.kind === "article";
  const readable = content?.status === "ready" && isArticle && Boolean(content.body);
  const metadata = [sourceHost(resource.url), isArticle ? content.author : null,
    isArticle ? content.publishedOn : null].filter(Boolean).join(" · ");
  const status = content?.status === "ready" && !readable ? "metadata_ready" : content?.status;
  const source = <a href={resource.url} target="_blank" rel="noreferrer">打开原网页 ↗</a>;
  const paragraphId = `web-source-${resourceId}`;

  // 从概览切到阅读后，等正文挂载再定位。焦点与滚动位置一起交给目标段落。
  useEffect(() => {
    if (!reading || !readable) return;
    const element = target === null ? readerTitle.current : document.getElementById(`${paragraphId}-${target}`);
    element?.focus();
  }, [paragraphId, readable, reading, target]);

  function openParagraph(number: number | null) {
    setTarget(number);
    setReading(true);
  }

  function returnToOverview() {
    setReading(false);
    requestAnimationFrame(() => overviewTitle.current?.focus());
  }

  if (reading && readable) {
    return (
      <section className="web-reader reading-view" aria-label="网页正文">
        <div className="bar"><button type="button" onClick={returnToOverview}>返回概览</button>{source}</div>
        <h2 ref={readerTitle} tabIndex={-1}>{title}</h2>
        <p className="resource-meta">{metadata}</p>
        <SourceArticle body={content.body ?? ""} headings={content.headings ?? []} id={paragraphId} />
      </section>
    );
  }

  return (
    <section className="web-reader" aria-label="资料概览">
      <h2 ref={overviewTitle} tabIndex={-1}>{title}</h2>
      <p className="resource-meta">{metadata}{content?.kind === "product" ? " · 商品页" : ""}</p>
      <div className="bar resource-overview-actions">
        {readable && <button type="button" className="primary" onClick={() => openParagraph(null)}>阅读全文</button>}
        {source}
        <button type="button" onClick={onEdit}>编辑分类</button>
        {(status === "not_started" || status === "needs_refresh" || content?.retryable) && (
          <button type="button" disabled={busy} onClick={retry}>
            {status === "not_started" ? "提取正文" : status === "needs_refresh" ? "重新提取正文" : "重试提取"}
          </button>
        )}
      </div>
      {classifications.length > 0 && (
        <ul className="resource-classifications" aria-label="当前分类">
          {classifications.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
        </ul>
      )}
      {error && <p role="alert">{error} <button type="button" onClick={() => setRefresh((value) => value + 1)}>刷新状态</button></p>}
      {!error && <p className="resource-meta" role="status">{content ? webContentLabel(status) : "正在读取网页信息…"}</p>}
      {status === "needs_refresh" && <p>建议重新提取这条资料，以确认正文内容。</p>}
      {status === "failed" && (
        <p>{failures[content?.errorCode ?? ""] ?? "网页提取未完成。"}</p>
      )}
      {readable && content.bodyVersion && (
        <ReadingAssistancePanel key={content.bodyVersion} api={api} resourceId={resourceId}
          bodyVersion={content.bodyVersion} hasOriginalOutline={Boolean(content.headings?.length)}
          onJump={openParagraph} onRefreshBody={() => setRefresh((value) => value + 1)} />
      )}
      <details className="resource-source">
        <summary>来源详情</summary>
        <p>{resource.url}</p>
        {content?.sourceUrl && content.sourceUrl !== resource.url && <p>提取来源 · {content.sourceUrl}</p>}
      </details>
    </section>
  );
}

/** 与后端使用相同的分隔和编号，原始标题用真实的来源偏移定位。 */
function SourceArticle({ body, headings, id }: { body: string; headings: WebContent["headings"]; id: string }) {
  const levels = new Map(headings.map(({ offset, level }) => [offset, level]));
  let offset = 0;
  const paragraphs = body.split("\n\n").map((text, index) => {
    const paragraph = { text, anchor: `${id}-${index + 1}`, level: levels.get(offset) };
    offset += text.length + 2;
    return paragraph;
  }).filter(({ text }) => text.trim());
  const outline = paragraphs.filter(({ level }) => level !== undefined);

  return (
    <article className="web-reader-body">
      {outline.length > 0 && (
        <nav className="web-source-outline" aria-label="原文目录">
          <h3>原文目录</h3>
          <ul>{outline.map(({ anchor, text, level }) => (
            <li key={anchor} data-level={level}><button type="button" onClick={() =>
              document.getElementById(anchor)?.focus()}>{text}</button></li>
          ))}</ul>
        </nav>
      )}
      {paragraphs.map(({ anchor, text, level }) => level === undefined
        ? <p key={anchor} id={anchor} tabIndex={-1}>{text}</p>
        : <p key={anchor} id={anchor} tabIndex={-1} className="web-source-heading"
          role="heading" aria-level={Math.min(6, level + 2)}>{text}</p>)}
    </article>
  );
}
