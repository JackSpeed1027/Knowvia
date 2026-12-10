import { useEffect, useState, type ReactNode } from "react";
import { AuthRequestError } from "../services/authApi";
import { workspaceError, type LibraryApi, type ReadingAssistance } from "../services/libraryDebugApi";
import { modelFailureMessages, modelProviderLabels } from "../services/modelFeedback";

const runningLabels = {
  preparing: "正在准备正文",
  waiting_model: "等待模型响应",
  validating: "正在核验正文引用",
};

function apiError(failure: unknown) {
  return failure instanceof TypeError ? "浏览器暂时无法联系 Knowvia，请检查网络后查询任务状态。" : workspaceError(failure);
}

/** 只在资料概览读取任务状态。离开时停止轮询，服务端任务继续运行。 */
export function ReadingAssistancePanel({ api, resourceId, bodyVersion, hasOriginalOutline, onJump, onRefreshBody,
  videoCitation, onSaveVideoSummary, visualReport }: {
  api: LibraryApi;
  resourceId: string;
  bodyVersion: string;
  hasOriginalOutline: boolean;
  onJump?: (paragraph: number) => void;
  onRefreshBody: () => void;
  videoCitation?: (paragraph: number) => { url: string; time: string } | undefined;
  onSaveVideoSummary?: () => void;
  visualReport?: ReactNode;
}) {
  const [view, setView] = useState<ReadingAssistance>();
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.readingAssistance(resourceId);
        if (!active) return;
        setView(body);
        setError("");
        if (body.status === "queued" || body.status === "running") timer = setTimeout(read, 1500);
        // 冷却结束后向服务器核对能否重试。较长等待分段计时，避免频繁请求。
        const retryAt = body.progress?.retryAt;
        if (retryAt) timer = setTimeout(read, Math.max(1500, Math.min(30_000, Date.parse(retryAt) - Date.now())));
      } catch (failure) {
        if (active) setError(apiError(failure));
      }
    }
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, resourceId, refresh]);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const { body } = await api.generateReadingAssistance(resourceId, bodyVersion);
      setView(body);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof AuthRequestError && failure.status === 409
        ? "正文已更新，请刷新正文后再生成。" : apiError(failure));
    } finally {
      setBusy(false);
    }
  }

  const matchingSource = view?.currentBodyVersion === bodyVersion;
  const canJump = matchingSource && view?.status === "ready";
  const result = view?.result;
  const progress = view?.progress;
  const coolingDown = Boolean(progress?.retryAt);

  return (
    <section className="reading-assistance" aria-label={videoCitation ? "视频摘要" : "AI 阅读辅助"}>
      <h3>{videoCitation ? "视频摘要" : "AI 阅读辅助"}</h3>
      {!view && !error && <p role="status">正在读取生成状态…</p>}
      {view && !view.configured && <p>尚未配置模型。前往 <a href="#/settings">AI 模型设置</a> 保存密钥。</p>}
      {view && !matchingSource && (
        <p>正文版本已更新。 <button type="button" onClick={onRefreshBody}>刷新正文</button></p>
      )}
      {view && view.status !== "not_started" && view.status !== "stale" && <TaskStatus view={view} />}
      {view?.status === "stale" && <p>以下已有结果对应旧版正文，重新生成后可定位到当前内容。</p>}
      {view?.status === "failed" && (
        <p role="alert">{modelFailureMessages[view.errorCode ?? ""] ?? "生成失败。"}
          {progress?.httpStatus && `（HTTP ${progress.httpStatus}）`}
          {view.configured && !view.canGenerate && !coolingDown && matchingSource && " 这个正文版本已达到尝试上限。"}
          {["model_auth", "model_permission", "model_balance", "model_quota", "model_missing"].includes(view.errorCode ?? "") &&
            <> <a href="#/settings">检查模型配置</a></>}
        </p>
      )}
      {error && <p role="alert">{error} <button type="button" onClick={onRefreshBody}>刷新正文</button>
        {" "}<button type="button" onClick={() => setRefresh((value) => value + 1)}>查询生成状态</button></p>}
      {view?.canGenerate && matchingSource && (
        <>
          <p className="resource-meta">点击生成会将当前正文片段发送到配置的模型服务，服务可能部署在云端。</p>
          <button type="button" disabled={busy} onClick={generate}>{
            busy ? "正在提交…" : view.status === "failed" ? "重试生成" :
              view.status === "stale" ? "重新生成" : "生成阅读辅助"
          }</button>
        </>
      )}
      {result && (
        <>
          {canJump && onSaveVideoSummary && <button type="button" onClick={onSaveVideoSummary}>将摘要整理为笔记</button>}
          {result.partial && <p className="resource-meta">{videoCitation
            ? "转录较长，本次摘要覆盖视频开头的部分内容。"
            : "正文较长，本次结果覆盖正文开头的部分内容。"}</p>}
          <h4>梗概</h4>
          <p className="ai-summary">{result.summary}</p>
          <h4>重点</h4>
          <ul>{result.points.map(({ text, paragraph }, index) => {
            const citation = canJump ? videoCitation?.(paragraph) : undefined;
            return <li key={index}>{text}{citation
              ? <> <a className="video-time-link" href={citation.url} target="_blank" rel="noreferrer">{citation.time} ↗</a></>
              : canJump && onJump && <> <button type="button" onClick={() => onJump(paragraph)}>查看原文第 {paragraph} 段</button></>
            }</li>;
          })}</ul>
          {!hasOriginalOutline && result.navigation.length > 0 && canJump && (
            <>
              <h4>{videoCitation ? "主题导航" : "AI 阅读导航"}</h4>
              <ul>{result.navigation.map(({ text, paragraph }, index) => {
                const citation = videoCitation?.(paragraph);
                return <li key={index}>{citation
                  ? <a className="video-time-link" href={citation.url} target="_blank" rel="noreferrer">{citation.time} · {text} ↗</a>
                  : onJump ? <button type="button" onClick={() => onJump(paragraph)}>{text}</button> : text}</li>;
              })}</ul>
            </>
          )}
          {canJump && visualReport}
        </>
      )}
    </section>
  );
}

/** 只呈现已知阶段和实际等待时间。计时不进入实时播报，避免读屏反复打断。 */
function TaskStatus({ view }: { view: ReadingAssistance }) {
  const progress = view.progress;
  const inFlight = view.status === "queued" || view.status === "running";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!inFlight && !progress?.retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [inFlight, progress?.retryAt]);
  const from = progress?.startedAt ?? progress?.updatedAt;
  const elapsed = from ? Math.max(0, Math.floor(((inFlight ? now : Date.parse(progress!.updatedAt)) - Date.parse(from)) / 1000)) : null;
  const remaining = progress?.retryAt ? Math.max(0, Math.ceil((Date.parse(progress.retryAt) - now) / 1000)) : null;
  const label = view.status === "queued" ? "已排队" : view.status === "running"
    ? runningLabels[progress?.phase ?? "waiting_model"] : view.status === "ready" ? "生成完成" : "生成失败";
  const provider = progress?.provider ? modelProviderLabels[progress.provider] ?? progress.provider : null;
  const model = view.model ?? progress?.requestedModel;
  return (
    <div className="ai-run-status">
      <strong role="status">{label}</strong>
      {(provider || model) && <span>{[provider, model].filter(Boolean).join(" · ")}</span>}
      {elapsed !== null && (inFlight || progress?.startedAt) && <span>{inFlight ? "已等待" : "用时"} {elapsed} 秒</span>}
      {remaining !== null && <span>{remaining > 0 ? `供应商要求等待 ${remaining} 秒后重试` : "正在确认重试状态…"}</span>}
      {inFlight && <small>可以继续阅读或关闭详情，任务会在后台运行。</small>}
    </div>
  );
}
