import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Captions, Check, Circle, Film, LoaderCircle } from "lucide-react";
import { ReadingAssistancePanel } from "./ReadingAssistancePanel";
import { ResourceDiscussion } from "./ResourceDiscussion";
import { ResourceQuestionPanel } from "./ResourceQuestionPanel";
import { VideoVisualReportPanel } from "./VideoVisualReportPanel";
import { AuthRequestError } from "../services/authApi";
import { workspaceError, type LibraryApi, type Resource, type WebContent } from "../services/libraryDebugApi";
import type { QuestionSource } from "../services/noteApi";
import { videoTimeLabel, videoTranscriptSource } from "../services/videoSource";
import "./videoReader.css";

const VideoSourceDraft = lazy(() => import("./WorkspaceNotes").then((module) => ({ default: module.VideoSourceDraft })));
const hosts = new Set(["www.bilibili.com", "m.bilibili.com", "bilibili.com", "b23.tv"]);
const failures: Record<string, string> = {
  video_source_invalid: "请使用 B 站单个视频的分享链接。",
  video_short_unresolved: "短链没有跳转到视频。请打开原链接并复制浏览器地址栏中的完整视频链接。",
  video_source_limited: "B 站暂时限制了请求，请稍后重试。",
  video_source_timeout: "取源或转写超过等待时间，可以稍后重试。",
  video_audio_unavailable: "B 站未返回可转写的音轨，视频可能要求登录、付费或已经不可用。",
  video_audio_incomplete: "仅取得部分音轨，无法生成完整视频摘要。",
  video_duration_limit: "当前分 P 超过 60 分钟的处理上限。可选择较短的分 P。",
  video_tools_unavailable: "本机的视频工具尚未配置。",
  video_model_unavailable: "本地语音模型未就绪，安装模型后可重试。",
  video_no_speech: "没有识别到可读字幕或语音。",
  video_cloud_unavailable: "云端快转暂未启用。你可以使用本机转写。",
  video_cloud_auth: "百炼拒绝了服务凭据。请检查北京地域的工作空间、密钥和模型权限。",
  video_cloud_balance: "百炼报告服务额度或账户余额不足。你可以检查云端账户或改用本机转写。",
  video_cloud_limited: "百炼暂时限制了请求频率。可以稍后重试或使用本机转写。",
  video_cloud_network: "后端连接百炼或临时存储失败。可以重试查询或改用本机转写。",
  video_cloud_timeout: "等待百炼结果超时。重试会先查询之前已提交的任务。",
  video_cloud_submission_unknown: "未能确认百炼是否收到请求。为避免重复提交，这条资料可改用本机转写。",
  video_cloud_task_unavailable: "百炼报告原任务已取消或不可查询。你可以改用本机转写。",
  video_cloud_result_invalid: "百炼返回的数据缺少可用的转写或时间戳。你可以改用本机转写。",
  video_cloud_upload_policy: "百炼未提供私有临时上传权限。你可以改用本机转写。",
  video_cloud_checkpoint: "云端任务状态未能保存。请稍后查询状态或使用本机转写。",
  video_cloud_failed: "百炼未完成转写。可以重试或使用本机转写。",
};
const phases: Record<string, string> = {
  video_source: "正在读取视频信息和字幕",
  video_audio: "正在获取音轨",
  video_transcribing: "正在本机转写音轨",
  video_cloud_upload: "正在上传音轨到百炼临时存储",
  video_cloud_queued: "百炼任务已提交，正在等待处理",
  video_cloud_running: "百炼正在转写音轨",
};

export function isBilibiliVideo(url: string) {
  try { return hosts.has(new URL(url).hostname); } catch { return false; }
}

/** 按后端段落编号映射时间。分 P 与 BV 号只从后端返回的规范来源读取。 */
function transcript(content?: WebContent) {
  if (!content?.sourceUrl || !content.body) return [];
  if (!videoTranscriptSource(content.sourceUrl)) return [];
  const sourceUrl = content.sourceUrl;
  return content.body.split("\n\n").flatMap((paragraph, index) => {
    const matched = /^\[t=(\d+)\] (.+)$/.exec(paragraph);
    if (!matched) return [];
    const second = Number(matched[1]);
    const url = new URL(sourceUrl);
    url.searchParams.set("t", String(second));
    return [{ paragraph: index + 1, text: matched[2], time: videoTimeLabel(second), url: url.href }];
  });
}

export function VideoReader({ api, resource, classifications, onEdit, hideOverviewHeading, onTitleChange, initialQuestionId }: {
  api: LibraryApi;
  resource: Resource;
  classifications: string[];
  onEdit?: () => void;
  hideOverviewHeading?: boolean;
  onTitleChange?: (title: string) => void;
  initialQuestionId?: string;
}) {
  const [content, setContent] = useState<WebContent>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [visible, setVisible] = useState(24);
  const [now, setNow] = useState(Date.now);
  const [asking, setAsking] = useState(Boolean(initialQuestionId));
  const [question, setQuestion] = useState("");
  const [focusedQuestion, setFocusedQuestion] = useState(initialQuestionId);
  const [noteSource, setNoteSource] = useState<QuestionSource>();
  const resourceId = resource.id;
  const title = content?.title || (resource.title.startsWith("http") ? "B 站视频" : resource.title);
  const rows = useMemo(() => transcript(content), [content]);
  const refresh = () => setRevision((value) => value + 1);
  const running = content?.status === "queued" || content?.status === "fetching";
  const ready = content?.status === "ready" && rows.length > 0;
  const allowance = content?.videoAllowance;
  const retryAt = content?.retryAt;
  const cooldown = retryAt ? Math.max(0, Math.ceil((Date.parse(retryAt) - now) / 1000)) : 0;

  useEffect(() => { onTitleChange?.(title); }, [onTitleChange, title]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.content(resourceId);
        if (!active) return;
        setContent(body);
        setError("");
        if (body.status === "queued" || body.status === "fetching") timer = setTimeout(read, 1800);
      } catch (failure) {
        if (active) setError(workspaceError(failure));
      }
    }
    void read();
    return () => { active = false; clearTimeout(timer); };
  }, [api, resourceId, revision]);

  useEffect(() => {
    if (!retryAt && !running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt, running]);

  async function retry(mode?: "local" | "cloud") {
    setBusy(true);
    setError("");
    try {
      const { body } = await (mode ? api.transcribeVideo(resourceId, mode) : api.retryContent(resourceId));
      setContent(body);
      refresh();
    } catch (failure) {
      if (mode && failure instanceof AuthRequestError && failure.status === 429) {
        setError("当前测试额度不足。你可以查询最新余额，或使用本机转写。");
      } else if (mode && failure instanceof AuthRequestError && failure.status === 409) {
        setError("百炼原任务的状态无法安全重试。你可以改用本机转写。");
      } else if (mode && failure instanceof AuthRequestError && failure.status === 503) {
        setError(failures.video_cloud_unavailable);
      } else {
        setError(workspaceError(failure));
      }
    } finally {
      setBusy(false);
    }
  }

  const cloudProgress = content?.videoPhase?.startsWith("video_cloud_");
  const stage = ready ? 2 : cloudProgress || content?.videoPhase === "video_transcribing" ? 1 : 0;
  const canStart = Boolean(content && !ready && !running);
  const quote = canStart ? content?.videoDurationSeconds : undefined;
  const choose = content?.status === "awaiting_transcription" || Boolean(quote && content?.status === "failed");
  const cloudAllowed = content?.videoCloudEnabled && content.errorCode !== "video_cloud_submission_unknown"
    && content.errorCode !== "video_cloud_task_unavailable";
  // 同一任务已有预留时，继续查询可以复用该额度。
  const cloudShortfall = Boolean(quote && allowance && quote > allowance.availableSeconds + allowance.resourceReservedSeconds);
  const showAllowance = allowance && (content?.videoCloudEnabled || allowance.resourceReservedSeconds > 0
    || content?.videoPhase === "video_cloud_asr");
  const progressLabel = !content ? "正在读取任务状态" : content.status === "queued" ? "等待处理"
    : phases[content.videoPhase ?? ""] ?? "正在读取视频";
  const elapsed = content?.updatedAt ? Math.max(0, Math.floor((now - Date.parse(content.updatedAt)) / 1000)) : 0;
  const processed = content?.videoCompletedSeconds ?? 0;
  const total = content?.videoTotalSeconds ?? 0;
  if (noteSource) return <Suspense fallback={<p role="status">正在打开笔记编辑器…</p>}>
    <VideoSourceDraft api={api} workspaceId={api.workspaceId} source={noteSource} onReturn={() => {
      if ("turnId" in noteSource) setFocusedQuestion(noteSource.turnId);
      setNoteSource(undefined);
    }} />
  </Suspense>;
  if (asking) return <ResourceQuestionPanel api={api} resourceId={resourceId} title={title}
    bodyVersion={ready ? content.bodyVersion ?? "" : ""} focusedQuestionId={focusedQuestion} selection={null}
    draft={question} onDraft={setQuestion} onReturn={() => setAsking(false)}
    onSaveVideoAnswer={(turnId) => setNoteSource({ resourceId, turnId })} />;

  return <section className="video-reader" aria-label="B 站视频">
    <header className="video-overview">
      <div className="video-overview-icon" aria-hidden="true"><Film size={22} /></div>
      <div className="video-overview-copy">
        <p className="video-kicker">B 站视频{content?.author && ` · ${content.author}`}</p>
        <h2 className={hideOverviewHeading ? "sr-only" : undefined}>{title}</h2>
        {content?.sourceDescription && <p className="video-description">{content.sourceDescription}</p>}
        {classifications.length > 0 && <ul className="resource-classifications" aria-label="当前分类">
          {classifications.map((name, index) => <li key={`${index}-${name}`}>{name}</li>)}
        </ul>}
      </div>
      <div className="video-actions">
        {ready && <button type="button" className="primary" onClick={() => { setFocusedQuestion(undefined); setAsking(true); }}>就这条视频提问</button>}
        <a className="button-like" href={resource.url} target="_blank" rel="noreferrer">打开原视频 <ArrowUpRight size={15} /></a>
        {onEdit && <button type="button" onClick={onEdit}>编辑分类</button>}
      </div>
    </header>

    {showAllowance && <section className="video-state video-allowance" aria-label="快转测试分钟包">
      <h3>快转测试分钟包</h3>
      <dl>
        <div><dt>可用</dt><dd>{videoTimeLabel(allowance.availableSeconds)}</dd></div>
        <div><dt>预留</dt><dd>{videoTimeLabel(allowance.reservedSeconds)}</dd></div>
        <div><dt>已用</dt><dd>{videoTimeLabel(allowance.usedSeconds)}</dd></div>
      </dl>
      {allowance.resourceReservedSeconds > 0 && <p>此视频预留 {videoTimeLabel(allowance.resourceReservedSeconds)}。
        {content?.status === "failed" && " 百炼任务结果还未确认，可重新查询或改用本机转写以释放空间预留。"}</p>}
      {content?.videoPhase === "video_cloud_asr" && <p>此视频结算 {videoTimeLabel(allowance.resourceUsedSeconds)}
        {content.videoCloudUsageMs == null ? "，供应商未返回有效语音时长，按预留时长结算。" : "，按有效语音秒数结算。"}</p>}
    </section>}
    {error && <div className="video-state" role="alert"><p>{error}</p>
      <button type="button" onClick={refresh}>查询最新状态</button>
    </div>}
    {!error && (running || !content) && <div className="video-state">
      <ol className="video-steps" aria-label="视频处理阶段">
        {["获取来源", "准备转录", "生成摘要"].map((label, index) => <li key={label}
          aria-current={stage === index ? "step" : undefined}>
          {stage > index ? <Check size={15} /> : stage === index ? <LoaderCircle size={15} className="video-spin" /> : <Circle size={15} />}
          {label}
        </li>)}
      </ol>
      <strong role="status">{progressLabel}</strong>
      {elapsed > 0 && <span className="video-elapsed">当前阶段已等待 {elapsed} 秒</span>}
      {total > 0 && content?.videoMode !== "cloud" && <div className="video-transcription-progress">
        <span>已完成 {videoTimeLabel(processed)} / {videoTimeLabel(total)}</span>
        <progress aria-label="已完成的转写时长" value={processed} max={total} />
      </div>}
      <p>可以离开此页，处理会在后台继续。</p>
    </div>}
    {canStart && <div className="video-state">
      <h3>{content?.errorCode ? "视频转写未完成" : choose ? "选择转写方式" : "准备分析这个视频"}</h3>
      <p>{content?.errorCode ? (failures[content.errorCode] ?? "视频处理未完成，可以重试。")
        : choose ? "未找到覆盖当前分 P 的可用字幕，转写后可生成摘要和时间戳。"
          : "将先尝试获取字幕，无字幕时再准备语音转写。"}</p>
      {processed > 0 && <p>本机已保留前 {videoTimeLabel(processed)} 的转写，使用本机转写可从断点继续。</p>}
      {choose && quote ? <div className="video-transcription-options">
        {cloudAllowed && <div>
          <strong>云端快转 · 阿里云百炼 Fun-ASR</strong>
          <p>当前分 P 时长 {videoTimeLabel(quote)}，最多预留等量测试额度。完成后优先按有效语音结算，多余预留会释放。音轨会上传至百炼私有临时存储。</p>
          {cloudShortfall && <p>工作空间测试额度不足，可以使用本机转写。</p>}
          <button type="button" className="primary" onClick={() => void retry("cloud")}
            disabled={busy || cooldown > 0 || cloudShortfall}>
            {content?.videoMode === "cloud" && content.status === "failed" ? "重试云端快转" : "确认使用云端快转"}
          </button>
        </div>}
        <div>
          <strong>本机转写</strong>
          <p>音轨留在 Knowvia 服务所在机器，使用本机语音模型生成转录。</p>
          <button type="button" onClick={() => void retry("local")} disabled={busy || cooldown > 0}>使用本机转写</button>
        </div>
        {busy && <p role="status">正在提交转写任务…</p>}
        {cooldown > 0 && <p>{cooldown} 秒后可重试</p>}
      </div> : <button type="button" className="primary" onClick={() => void retry()} disabled={busy || cooldown > 0}>
        {busy ? "正在提交…" : cooldown ? `${cooldown} 秒后可重试` : content?.errorCode ? "重试获取" : "开始分析"}
      </button>}
    </div>}
    {ready && content.bodyVersion && <>
      <p className="video-source-tag"><Captions size={16} /> {content.videoPhase === "video_subtitle" ? "来源字幕"
        : content.videoPhase === "video_cloud_asr" ? "百炼云端快转" : "本机语音转写"} · {rows.length} 段
        {content.videoPhase === "video_cloud_asr" && content.videoCloudUsageMs != null
          && ` · 有效语音 ${videoTimeLabel(Math.round(content.videoCloudUsageMs / 1000))}`}
      </p>
      <ReadingAssistancePanel key={content.bodyVersion} api={api} resourceId={resourceId}
        bodyVersion={content.bodyVersion} hasOriginalOutline={false}
        onSaveVideoSummary={() => setNoteSource({ resourceId, summaryVersion: content.bodyVersion! })}
        visualReport={<VideoVisualReportPanel api={api} resource={resourceId} version={content.bodyVersion} />}
        onRefreshBody={refresh} videoCitation={(paragraph) => rows.find((row) => row.paragraph === paragraph)} />
      <details className="video-transcript">
        <summary>查看带时间戳的转录</summary>
        <ol>{rows.slice(0, visible).map((row) => <li key={row.paragraph}>
          <a className="video-time-link" href={row.url} target="_blank" rel="noreferrer" aria-label={`在 B 站跳到 ${row.time}`}>{row.time}</a>
          <span>{row.text}</span>
        </li>)}</ol>
        {visible < rows.length && <button type="button" onClick={() => setVisible((count) => count + 24)}>显示更多片段</button>}
      </details>
    </>}
    <ResourceDiscussion api={api.discussion} resourceId={resourceId} />
  </section>;
}
