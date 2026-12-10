import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AuthRequestError } from "../services/authApi";
import { workspaceError, type LibraryApi, type VideoVisualReport } from "../services/libraryDebugApi";
import { modelFailureMessages } from "../services/modelFeedback";

const issues: Record<string, string> = {
  visual_source_unavailable: "未能取得这个分 P 的可用视频画面。",
  visual_media_limit: "可用视频轨道超过本机 192 MiB 的处理上限。",
  visual_tools_unavailable: "本机抽帧工具未就绪，请检查 Python、yt-dlp 和 FFmpeg。",
  visual_capture_timeout: "取源或抽帧超时，可以稍后重试。",
  visual_no_distinct_frame: "候选片段未发现对比度足够且彼此不同的画面。",
  visual_capture_failed: "画面生成未完成，可以重试。",
  visual_stale: "视频转录已更新，请从新版摘要生成画面证据。",
  visual_analysis_invalid: "视觉模型未返回可读说明。截图已保留。",
  visual_analysis_interrupted: "视觉识别中断，截图已保留。",
};

/** 任务与摘要独立。页面离开时停止轮询，服务端工作继续。 */
export function VideoVisualReportPanel({ api, resource, version }: { api: LibraryApi; resource: string; version: string }) {
  const [view, setView] = useState<VideoVisualReport>();
  const [revision, setRevision] = useState(0);
  const [analyze, setAnalyze] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => setRevision((current) => current + 1);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.visualReport(resource, version);
        if (!active) return;
        setView(body);
        if (body.status === "queued" || body.status === "running") timer = setTimeout(read, 1800);
      } catch (failure) {
        if (active) setError(workspaceError(failure));
      }
    }
    setError("");
    void read();
    return () => { active = false; clearTimeout(timer); };
  }, [api, resource, version, revision]);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const { body } = await api.generateVisualReport(resource, version, analyze);
      setView(body);
      refresh();
    } catch (failure) {
      setError(failure instanceof AuthRequestError && failure.status === 409
        ? "当前摘要或视觉模型已变化，请刷新视频详情后重试。" : workspaceError(failure));
    } finally {
      setBusy(false);
    }
  }

  const running = view?.status === "queued" || view?.status === "running";
  const canStart = view?.status === "not_started" || view?.status === "failed";
  const issue = view?.errorCode;
  return <div className="video-visual-report">
    <h4>画面证据</h4>
    {!view && !error && <p role="status">正在读取画面报告状态…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={refresh}>查询状态</button></p>}
    {issue && <p role="status">{issues[issue] ?? modelFailureMessages[issue] ?? "视觉分析未完成，已取得的截图仍可查看。"}</p>}
    {running && <p role="status">{view.status === "queued" ? "画面任务已排队" : "正在取源、抽帧并筛选画面"}，可以离开此页。</p>}
    {canStart && <>
      <p>从视频重点和主题导航附近提取画面，最多保留 4 张。</p>
      {view.visionModel && <label><input type="checkbox" checked={analyze}
        onChange={(event) => setAnalyze(event.target.checked)} />
        使用 {view.visionModel} 识别画面，会发送候选截图和相关文字。
      </label>}
      <button type="button" disabled={busy} onClick={() => void generate()}>
        {busy ? "正在提交…" : view.status === "failed" ? "重试画面报告" : "生成画面报告"}
      </button>
    </>}
    {view?.status === "ready" && <div className="video-evidence-frames">
      {view.frames.map((frame) => <figure key={frame.index}>
        <img src={api.visualReportImage(resource, version, frame.index)} alt={`${frame.timestamp} 的视频画面`} loading="lazy" />
        <figcaption>
          <div><strong>{frame.topic}</strong>
            <a className="video-time-link" href={frame.sourceUrl} target="_blank" rel="noreferrer">
              {frame.timestamp}.{String(frame.millis % 1000).padStart(3, "0")} <ArrowUpRight size={14} />
            </a>
          </div>
          <p>{frame.description ? `模型画面说明 · ${frame.description}` : "画面内容待人工核对。"}</p>
          <details><summary>查看相关转录</summary><p>{frame.quote}</p></details>
        </figcaption>
      </figure>)}
    </div>}
  </div>;
}
