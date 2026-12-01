import { useEffect, useState } from "react";
import { AuthRequestError } from "../services/authApi";
import { workspaceError, type LibraryApi, type ReadingAssistance } from "../services/libraryDebugApi";

const failureMessages: Record<string, string> = {
  model_auth: "模型服务未通过鉴权，请检查后端密钥。",
  model_rate_limit: "模型服务暂时限流，请稍后重试。",
  model_timeout: "模型响应超时，请稍后重试。",
  model_unavailable: "暂时无法连接模型服务。",
  model_request: "模型服务未接受请求，请检查模型名称及协议配置。",
  invalid_output: "模型返回的内容或段落引用不符合要求。",
  model_output_empty: "模型未返回可用的梗概，请重试。",
  model_output_truncated: "模型输出在完成前已截断，请重试。",
  model_response_format: "模型服务返回了无法读取的响应，请重试。",
  reading_output_format: "模型未按要求生成梗概，请重试。",
  reading_references_missing: "模型未提供可定位到正文的重点，请重试。",
  credential_unavailable: "暂时无法读取工作空间的 API 密钥，请检查服务器加密配置。",
  worker_interrupted: "生成多次中断，任务已结束。",
};

/** 只在资料概览读取任务状态。离开时停止轮询，服务端任务继续运行。 */
export function ReadingAssistancePanel({ api, resourceId, bodyVersion, hasOriginalOutline, onJump, onRefreshBody }: {
  api: LibraryApi;
  resourceId: string;
  bodyVersion: string;
  hasOriginalOutline: boolean;
  onJump: (paragraph: number) => void;
  onRefreshBody: () => void;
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

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const { body } = await api.generateReadingAssistance(resourceId, bodyVersion);
      setView(body);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof AuthRequestError && failure.status === 409
        ? "正文已更新，请刷新正文后再生成。" : workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  const matchingSource = view?.currentBodyVersion === bodyVersion;
  const canJump = matchingSource && view?.status === "ready";
  const result = view?.result;

  return (
    <section className="reading-assistance" aria-label="AI 阅读辅助">
      <h3>AI 阅读辅助</h3>
      {!view && !error && <p role="status">正在读取生成状态…</p>}
      {view && !view.configured && <p>尚未配置模型。前往 <a href="#/settings">AI 模型设置</a> 保存密钥。</p>}
      {view && !matchingSource && (
        <p>正文版本已更新。 <button type="button" onClick={onRefreshBody}>刷新正文</button></p>
      )}
      {view?.status === "queued" && <p role="status">等待模型生成…</p>}
      {view?.status === "running" && <p role="status">正在生成梗概和重点…</p>}
      {view?.status === "stale" && <p>以下已有结果对应旧版正文，重新生成后可定位到当前内容。</p>}
      {view?.status === "failed" && (
        <p role="alert">{failureMessages[view.errorCode ?? ""] ?? "生成失败。"}
          {view.configured && !view.canGenerate && matchingSource && " 这个正文版本已达到尝试上限。"}</p>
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
          {result.partial && <p className="resource-meta">正文较长，本次结果覆盖正文开头的部分内容。</p>}
          <h4>梗概</h4>
          <p>{result.summary}</p>
          <h4>重点</h4>
          <ul>{result.points.map(({ text, paragraph }, index) => (
            <li key={index}>{text}{canJump && (
              <> <button type="button" onClick={() => onJump(paragraph)}>查看原文第 {paragraph} 段</button></>
            )}</li>
          ))}</ul>
          {!hasOriginalOutline && result.navigation.length > 0 && canJump && (
            <>
              <h4>AI 阅读导航</h4>
              <ul>{result.navigation.map(({ text, paragraph }, index) => (
                <li key={index}><button type="button" onClick={() => onJump(paragraph)}>{text}</button></li>
              ))}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
