import { useEffect, useRef, useState } from "react";
import { workspaceError, type LibraryApi, type QuestionSelection, type Resource, type WebContent } from "../services/libraryDebugApi";
import { StatusBadge } from "../components/WorkspaceUI";
import { ReadingAssistancePanel } from "./ReadingAssistancePanel";
import { ResourceQuestionPanel } from "./ResourceQuestionPanel";
import { SaveExcerptPanel } from "./SaveExcerptPanel";
import { ResourceDiscussion } from "./ResourceDiscussion";
import { isBilibiliVideo, VideoReader } from "./VideoReader";

const labels: Record<string, string> = {
  not_started: "尚未提取",
  queued: "等待提取",
  fetching: "正在提取",
  awaiting_transcription: "待选择转写方式",
  ready: "正文已就绪",
  failed: "提取失败",
  needs_refresh: "待重新提取",
  metadata_ready: "网页信息已就绪",
};

const failures: Record<string, string> = {
  blocked_address: "此地址无法作为公开网页提取。",
  unsupported_type: "来源返回的内容格式暂不支持。",
  redirect_limit: "来源跳转次数过多或跳转无效。",
  too_large: "网页超过提取大小限制，未完成正文下载。",
  http_error: "原网站暂未返回可读取的正文。",
  no_text: "未找到可读取的正文，页面可能需要登录或在浏览器执行脚本。",
  network: "上次提取未完成，当时没有记录具体失败阶段。重试可重新诊断。",
  dns_failed: "Knowvia 后端未能解析网站域名，尚未收到网页响应。浏览器可能使用不同的 DNS 或代理。",
  connect_failed: "Knowvia 后端未能与网站建立连接。若浏览器可访问，可先打开原网页。",
  tls_failed: "Knowvia 后端未能建立 HTTPS 安全连接。",
  fetch_timeout: "Knowvia 后端下载网页超时。",
  response_interrupted: "网页响应未完整接收。",
  invalid_encoding: "网站返回的压缩数据无法解码。",
  invalid_response: "网站或链接返回了无法处理的响应。",
  parse_failed: "已下载网页，正文解析未完成。",
  worker_interrupted: "后台提取中断，请重新发起。",
  http_status_401: "原站要求登录（HTTP 401）。可在浏览器打开原网页。",
  http_status_403: "原站拒绝了 Knowvia 的请求（HTTP 403）。可在浏览器打开原网页。",
  http_status_404: "原站报告页面不存在（HTTP 404）。请检查链接。",
  http_status_429: "原站暂时限制请求（HTTP 429）。请稍后重试。",
};

function extractionIssue(code: string) {
  if (failures[code]) return failures[code];
  if (/^http_status_[1-5][0-9]{2}$/.test(code)) return `原站返回 HTTP ${code.slice(12)}，本次未取得网页正文。`;
  return "网页提取未完成。";
}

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

type ReaderProps = {
  api: LibraryApi;
  resource: Resource;
  classifications: string[];
  onEdit?: () => void;
  initialSource?: { version: string; paragraph: number };
  initialQuestionId?: string;
  hideOverviewHeading?: boolean;
  onTitleChange?: (title: string) => void;
};

/** 旧网页仍使用原有阅读布局。B 站使用独立的转录与时间戳视图。 */
export function WebReader(props: ReaderProps) {
  return isBilibiliVideo(props.resource.url) ? <VideoReader {...props} /> : <ArticleReader {...props} />;
}

/** 只渲染服务端提取的纯文本。关闭资料详情时取消后续轮询。 */
function ArticleReader({ api, resource, classifications, onEdit, initialSource, initialQuestionId, hideOverviewHeading = false, onTitleChange }: ReaderProps) {
  const resourceId = resource.id;
  const [content, setContent] = useState<WebContent>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [reading, setReading] = useState(Boolean(initialSource));
  const [asking, setAsking] = useState(Boolean(initialQuestionId));
  const [selection, setSelection] = useState<QuestionSelection | null>(null);
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState<number | null>(initialSource?.paragraph ?? null);
  const [capture, setCapture] = useState<{ selection: QuestionSelection; version: string } | null>(null);
  const [acceptCurrent, setAcceptCurrent] = useState(false);
  const [now, setNow] = useState(Date.now);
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
  // 外层独立详情复用同一标题，正文提取成功后不能继续显示 URL 域名占位。
  useEffect(() => {
    onTitleChange?.(title);
  }, [onTitleChange, title]);
  const isArticle = content?.kind === "article";
  const readable = content?.status === "ready" && isArticle && Boolean(content.body);
  const sourceMismatch = Boolean(initialSource && !acceptCurrent && content && initialSource.version !== content.bodyVersion);
  const metadata = [sourceHost(resource.url), isArticle ? content.author : null,
    isArticle ? content.publishedOn : null].filter(Boolean).join(" · ");
  const status = content?.status === "ready" && !readable ? "metadata_ready" : content?.status;
  const retryAt = content?.retryAt;
  // 以服务端的可重试时间为准，详情重新打开后仍可恢复冷却显示。
  useEffect(() => {
    if (!retryAt) return;
    const update = () => {
      setNow(Date.now());
      if (Date.now() >= Date.parse(retryAt)) clearInterval(timer);
    };
    const timer = setInterval(update, 250);
    update();
    return () => clearInterval(timer);
  }, [retryAt]);
  const cooling = retryAt ? Math.max(0, Math.ceil((Date.parse(retryAt) - now) / 1000)) : 0;
  const source = <a className="source-external-link" href={resource.url} target="_blank" rel="noreferrer">打开原网页 ↗</a>;
  const paragraphId = `web-source-${resourceId}`;

  // 从概览切到阅读后，等正文挂载再定位。焦点与滚动位置一起交给目标段落。
  useEffect(() => {
    if (!reading || !readable || asking || capture || sourceMismatch) return;
    const element = target === null ? readerTitle.current : document.getElementById(`${paragraphId}-${target}`);
    element?.focus();
  }, [paragraphId, readable, reading, asking, target, capture, sourceMismatch]);

  function openParagraph(number: number | null) {
    setAsking(false);
    setTarget(number);
    setReading(true);
  }

  function returnToOverview() {
    setReading(false);
    requestAnimationFrame(() => overviewTitle.current?.focus());
  }

  if (capture) return <SaveExcerptPanel api={api.notes} resourceId={resourceId} bodyVersion={capture.version}
    selection={capture.selection} sourceTitle={title} onClose={() => setCapture(null)} />;

  if (sourceMismatch) return <section className="web-reader">
    <h2>{title}</h2>
    <p role="status">来源正文已更新或暂不可用。返回上一页可查看当时的原文引文。</p>
    <div className="bar">{readable && <button type="button" onClick={() => {
      setTarget(null);
      setAcceptCurrent(true);
    }}>阅读当前版本</button>}{source}</div>
  </section>;

  if (asking && (initialQuestionId || (readable && content.bodyVersion))) {
    return <ResourceQuestionPanel api={api} resourceId={resourceId} bodyVersion={readable ? content.bodyVersion ?? "" : ""} title={title}
      focusedQuestionId={initialQuestionId}
      selection={selection} draft={draft} onDraft={setDraft} onClearSelection={() => setSelection(null)}
      onReturn={() => { setAsking(false); requestAnimationFrame(() => (reading ? readerTitle : overviewTitle).current?.focus()); }}
      onJump={openParagraph} />;
  }

  function startQuestion(selected: QuestionSelection | null) {
    setSelection(selected);
    setAsking(true);
  }

  if (reading && readable) {
    return (
      <section className="web-reader reading-view" aria-label="网页正文">
        <header className="reader-heading">
          <div className="bar"><button type="button" onClick={returnToOverview}>返回概览</button>{source}</div>
          <h2 ref={readerTitle} tabIndex={-1}>{title}</h2>
          <p className="resource-meta">{metadata}</p>
        </header>
        <SourceArticle body={content.body ?? ""} headings={content.headings ?? []} id={paragraphId}
          onAsk={startQuestion} onCapture={(selected) => {
            if (!content.bodyVersion) return;
            setTarget(selected.paragraph);
            setCapture({ selection: selected, version: content.bodyVersion });
          }} />
      </section>
    );
  }

  return (
    <section className="web-reader resource-overview" aria-label="资料概览">
      {!hideOverviewHeading && <><h2 ref={overviewTitle} tabIndex={-1}>{title}</h2>
        <p className="resource-meta">{metadata}{content?.kind === "product" ? " · 商品页" : ""}</p></>}
      {hideOverviewHeading && <h2 ref={overviewTitle} tabIndex={-1} className="sr-only">{title}</h2>}
      <div className="bar resource-overview-actions">
        {readable && <button type="button" className="primary" onClick={() => openParagraph(null)}>阅读全文</button>}
        {readable && <button type="button" onClick={() => startQuestion(selection)}>就这篇资料提问</button>}
        {source}
        {onEdit && <button type="button" onClick={onEdit}>编辑分类</button>}
        {(status === "not_started" || status === "needs_refresh" || status === "failed" || content?.retryable) && (
          <button type="button" disabled={busy || cooling > 0} onClick={retry}>
            {status === "not_started" ? "提取正文" : status === "needs_refresh" ? "重新提取正文" : "重试提取"}
          </button>
        )}
      </div>
      {content?.sourceDescription && <p className="resource-description"><strong>原站简介</strong> · {content.sourceDescription}</p>}
      {classifications.length > 0 && (
        <ul className="resource-classifications" aria-label="当前分类">
          {classifications.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
        </ul>
      )}
      {error && <p role="alert">{error} <button type="button" onClick={() => setRefresh((value) => value + 1)}>刷新状态</button></p>}
      {!error && <div className="resource-processing-status" role="status">{content
        ? <StatusBadge tone={status === "failed" ? "danger" : status === "ready" || status === "metadata_ready" ? "success"
          : status === "queued" || status === "fetching" ? "info" : "neutral"}>{webContentLabel(status)}</StatusBadge>
        : <StatusBadge tone="info">正在读取网页信息…</StatusBadge>}</div>}
      {status === "needs_refresh" && <p>建议重新提取这条资料，以确认正文内容。</p>}
      {(status === "failed" || (status === "metadata_ready" && content?.errorCode)) &&
        <p>{extractionIssue(content?.errorCode ?? "")}{cooling > 0 && ` ${cooling} 秒后可重试。`}</p>}
      {readable && content.bodyVersion && (
        <ReadingAssistancePanel key={content.bodyVersion} api={api} resourceId={resourceId}
          bodyVersion={content.bodyVersion} hasOriginalOutline={Boolean(content.headings?.length)}
          onJump={openParagraph} onRefreshBody={() => setRefresh((value) => value + 1)} />
      )}
      <ResourceDiscussion api={api.discussion} resourceId={resourceId} />
      <details className="resource-source">
        <summary>来源详情</summary>
        <p>{resource.url}</p>
        {content?.sourceUrl && content.sourceUrl !== resource.url && <p>提取来源 · {content.sourceUrl}</p>}
      </details>
    </section>
  );
}

/** 与后端使用相同的分隔和编号，原始标题用真实的来源偏移定位。 */
function SourceArticle({ body, headings, id, onAsk, onCapture }: {
  body: string; headings: WebContent["headings"]; id: string; onAsk: (selection: QuestionSelection | null) => void;
  onCapture: (selection: QuestionSelection) => void;
}) {
  const article = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<QuestionSelection | null>(null);
  const [selectionHint, setSelectionHint] = useState("");
  // 窄屏默认收起目录，桌面打开目录后仍保留完整的正文列。
  const [outlineOpen, setOutlineOpen] = useState(() => window.matchMedia("(min-width: 1050px)").matches);
  useEffect(() => {
    function readSelection() {
      const native = window.getSelection();
      if (!native || native.isCollapsed || !native.rangeCount) return;
      const range = native.getRangeAt(0);
      const paragraph = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-source-paragraph]");
      const start = paragraph(range.startContainer);
      const end = paragraph(range.endContainer);
      if (!start || !article.current?.contains(start)) return;
      const text = range.toString().trim();
      if (start !== end || text.length > 1000) {
        setSelection(null);
        setSelectionHint("请在同一段内选取不超过 1000 字的内容。");
        return;
      }
      if (!text) return;
      setSelection({ paragraph: Number(start.dataset.sourceParagraph), text });
      setSelectionHint("");
    }
    document.addEventListener("selectionchange", readSelection);
    return () => document.removeEventListener("selectionchange", readSelection);
  }, []);
  const levels = new Map(headings.map(({ offset, level }) => [offset, level]));
  let offset = 0;
  const paragraphs = body.split("\n\n").map((text, index) => {
    const paragraph = { text, number: index + 1, anchor: `${id}-${index + 1}`, level: levels.get(offset) };
    offset += text.length + 2;
    return paragraph;
  }).filter(({ text }) => text.trim());
  const outline = paragraphs.filter(({ level }) => level !== undefined);

  return (
    <article className="web-reader-body" ref={article}>
      <div className="question-reader-tools">
        <div className="bar">
          <button type="button" onClick={() => onAsk(null)}>就这篇资料提问</button>
          {selection && <button type="button" className="primary" onClick={() => onAsk(selection)}>就选段提问</button>}
          {selection && <button type="button" onClick={() => onCapture(selection)}>保存摘录</button>}
          {selection && <button type="button" onClick={() => { window.getSelection()?.removeAllRanges(); setSelection(null); }}>清除选段</button>}
        </div>
        <small className="resource-meta">{selectionHint || (selection
          ? `第 ${selection.paragraph} 段 · ${selection.text.slice(0, 42)}${selection.text.length > 42 ? "…" : ""}`
          : "选中同一段内的文字，可以保存摘录或提问。")}</small>
      </div>
      <div className={outline.length ? "reader-columns has-outline" : "reader-columns"}>
      {outline.length > 0 && (
        <details className="web-source-outline" open={outlineOpen} onToggle={(event) => setOutlineOpen(event.currentTarget.open)}>
          <summary>原文目录</summary>
          <nav aria-label="原文目录">
          <ul>{outline.map(({ anchor, text, level }) => (
            <li key={anchor} data-level={level}><button type="button" onClick={() =>
              document.getElementById(anchor)?.focus()}>{text}</button></li>
          ))}</ul>
          </nav>
        </details>
      )}
      <div className="reader-text">
      {paragraphs.map(({ anchor, number, text, level }) => level === undefined
        ? <p key={anchor} id={anchor} tabIndex={-1} data-source-paragraph={number}>{text}</p>
        : <p key={anchor} id={anchor} tabIndex={-1} data-source-paragraph={number} className="web-source-heading"
          role="heading" aria-level={Math.min(6, level + 2)}>{text}</p>)}
      </div>
      </div>
    </article>
  );
}
