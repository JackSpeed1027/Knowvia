import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthRequestError } from "../services/authApi";
import { type LibraryApi, type QuestionHistory, type QuestionSelection, type QuestionTurn } from "../services/libraryDebugApi";
import { modelFailureMessages, modelProviderLabels } from "../services/modelFeedback";

/** 单篇问题列表由服务端恢复。网络重发沿用相同请求 ID，避免重复调用模型。 */
export function ResourceQuestionPanel({ api, resourceId, bodyVersion, title, selection, draft, onDraft, focusedQuestionId,
  onClearSelection, onReturn, onJump, onSaveVideoAnswer }: {
  api: LibraryApi;
  resourceId: string;
  bodyVersion: string;
  title: string;
  selection: QuestionSelection | null;
  draft: string;
  onDraft: (text: string) => void;
  onClearSelection?: () => void;
  onReturn: () => void;
  onJump?: (paragraph: number) => void;
  onSaveVideoAnswer?: (turnId: string) => void;
  focusedQuestionId?: string;
}) {
  const [history, setHistory] = useState<QuestionHistory>();
  const [older, setOlder] = useState<QuestionTurn[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>();
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [focusedTurn, setFocusedTurn] = useState<QuestionTurn>();
  const submitted = useRef<{ signature: string; id: string } | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const focusedHeading = useRef<HTMLHeadingElement>(null);
  const positioned = useRef(false);
  const acting = useRef(false);

  useEffect(() => { if (!focusedQuestionId) composer.current?.focus(); }, [focusedQuestionId]);

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.questions(resourceId);
        if (!active) return;
        setHistory(body);
        if (body.turns.some((turn) => pending(turn) || (turn.retryAt !== null && Date.parse(turn.retryAt) > Date.now()))) {
          timeout = setTimeout(read, 1500);
        }
      } catch {
        if (active) setError("暂时无法读取问答历史。");
      }
    }
    void read();
    return () => { active = false; clearTimeout(timeout); };
  }, [api, resourceId, refresh]);

  const listedFocus = history?.turns.some((turn) => turn.id === focusedQuestionId) ?? false;
  useEffect(() => {
    if (!focusedQuestionId || listedFocus) return;
    // 历史深链可定位首屏之外的问答，无须逐页加载。
    let active = true;
    api.question(resourceId, focusedQuestionId)
      .then(({ body }) => { if (active) setFocusedTurn(body); })
      .catch(() => { if (active) setError("无法读取指定的问答。"); });
    return () => { active = false; };
  }, [api, resourceId, focusedQuestionId, listedFocus, refresh]);

  const recent = history?.turns ?? [];
  const turns = [...recent, ...older.filter((item) => !recent.some((turn) => turn.id === item.id))];
  if (focusedTurn && !turns.some((turn) => turn.id === focusedTurn.id)) turns.unshift(focusedTurn);
  const hasFocus = turns.some((turn) => turn.id === focusedQuestionId);
  useEffect(() => {
    if (!hasFocus || positioned.current) return;
    focusedHeading.current?.focus();
    positioned.current = true;
  }, [hasFocus]);
  const hasPending = turns.some(pending);
  const next = olderCursor === undefined ? history?.nextCursor : olderCursor;

  function update(turn: QuestionTurn) {
    // 暂时保留最新响应，随后以数据库历史核对状态。
    setHistory((previous) => previous && ({ ...previous, turns: [turn, ...previous.turns.filter((item) => item.id !== turn.id)] }));
    setOlder((previous) => previous.filter((item) => item.id !== turn.id));
    setRefresh((value) => value + 1);
  }

  async function perform(action: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      const status = failure instanceof AuthRequestError ? failure.status : 0;
      setError(status === 409 ? "正文可能已更新，或已有问题正在处理。请返回正文或刷新问答状态。"
        : status === 400 ? "请检查问题长度和选段。若原文已变更，请重新选择。"
          : status === 401 ? "登录状态已失效，请重新登录。"
            : "暂时无法确认操作结果。可以刷新问答状态或重试。");
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!bodyVersion || !question || hasPending || !history?.configured) return;
    const signature = JSON.stringify([bodyVersion, question, selection]);
    if (submitted.current?.signature !== signature) submitted.current = { signature, id: crypto.randomUUID() };
    const id = submitted.current.id;
    void perform(async () => {
      const { body } = await api.askQuestion(resourceId, id, bodyVersion, question, selection);
      submitted.current = null;
      onDraft("");
      onClearSelection?.();
      update(body);
    });
  }

  return (
    <section className="web-reader resource-questions" data-video-source={onSaveVideoAnswer ? "" : undefined}
      aria-label={onSaveVideoAnswer ? "视频问答" : "单篇资料问答"}>
      <button type="button" onClick={onReturn}>{onSaveVideoAnswer ? "返回视频摘要" : "返回资料"}</button>
      <h2>{onSaveVideoAnswer ? "就这条视频提问" : "就这篇资料提问"}</h2>
      <p className="resource-meta">{title}</p>
      {bodyVersion ? <form className="question-composer" onSubmit={ask}>
        {selection && <div className="question-selection">
          <strong>第 {selection.paragraph} 段选文</strong>
          <blockquote>{selection.text}</blockquote>
          <button type="button" disabled={busy} onClick={onClearSelection}>清除选段</button>
        </div>}
        <label htmlFor={`question-${resourceId}`}>你的问题</label>
        <textarea ref={composer} id={`question-${resourceId}`} rows={3} required maxLength={600}
          placeholder={onSaveVideoAnswer ? "例如：视频里为什么要先设置环境变量？" : "例如：这篇文章用什么证据支持它的结论？"} value={draft} readOnly={busy}
          onChange={(event) => onDraft(event.target.value)} />
        <p className="resource-meta">{onSaveVideoAnswer ? "发送后，问题和视频转录片段会交给当前配置的模型服务。"
          : "发送后，问题和这篇资料的相关正文会交给当前配置的模型服务。"}</p>
        <div className="bar">
          <button type="submit" className="primary" disabled={busy || !draft.trim() || !history?.configured || hasPending}>
            {hasPending ? "已有问题处理中" : busy ? "处理中…" : "发送问题"}
          </button>
          {history && !history.configured && <a href="#/settings">配置 AI 模型</a>}
        </div>
      </form> : <p className="resource-meta">当前正文暂不可用，仍可查看已有问答。</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => {
        setError("");
        setRefresh((value) => value + 1);
      }}>刷新问答状态</button></p>}
      <h3>问答记录</h3>
      {!history && !error && <p role="status">正在读取记录…</p>}
      {history && turns.length === 0 && <p className="resource-meta">这篇资料还没有问答记录。</p>}
      <ol className="question-turns">
        {turns.map((turn) => {
          const current = turn.bodyVersion === bodyVersion;
          const cooling = turn.retryAt !== null && Date.parse(turn.retryAt) > Date.now();
          return (
            <li className="question-turn" key={turn.id}>
              <h4 ref={turn.id === focusedQuestionId ? focusedHeading : undefined} tabIndex={-1}>{turn.question}</h4>
              <p className="resource-meta">{[modelProviderLabels[turn.provider] ?? turn.provider, turn.model].filter(Boolean).join(" · ")}</p>
              {turn.selection && <blockquote>第 {turn.selection.paragraph} 段选文 · {turn.selection.text}</blockquote>}
              {pending(turn) && <p role="status">{turn.status === "queued" ? "已排队" : "正在等待模型并核验引用"}。关闭详情后会继续处理。</p>}
              {turn.status === "failed" && <div>
                <p role="alert">{turn.errorCode === "content_changed" ? "正文已更新，请基于新版重新提问。" :
                  modelFailureMessages[turn.errorCode ?? ""] ?? "这次提问未完成。"}{cooling && " 正在等待供应商允许重试。"}</p>
                {current && turn.retryable && <button type="button" disabled={busy || hasPending || cooling || !history?.configured}
                  onClick={() => void perform(async () => update((await api.retryQuestion(resourceId, turn.id)).body))}>重试此问题</button>}
              </div>}
              {turn.answer && <>
                <p className="question-answer">{turn.answer.text}</p>
                {turn.answer.partial && <small className="resource-meta">{onSaveVideoAnswer
                  ? "已在整条转录中查找，本次回答依据选出的相关片段。" : "本次回答依据提供给模型的部分正文。"}</small>}
                {!current && <p className="resource-meta">回答基于旧版正文，保留引文供核对。</p>}
                {onSaveVideoAnswer && turn.status === "ready" && turn.answer.citations.length > 0 &&
                  <button type="button" onClick={() => onSaveVideoAnswer(turn.id)}>将回答整理为笔记</button>}
                {turn.answer.citations.length > 0 && <details className="question-citations" open>
                  <summary>原文依据（{turn.answer.citations.length}）</summary>
                  <ul>{turn.answer.citations.map(({ paragraph, quote, sourceUrl, timestamp }) => <li key={`${paragraph}-${quote}`}>
                    <blockquote>{quote}</blockquote>
                    {sourceUrl && timestamp
                      ? <a className="video-time-link" href={sourceUrl} target="_blank" rel="noreferrer">回看 {timestamp} ↗</a>
                      : current && onJump && <button type="button" onClick={() => onJump(paragraph)}>查看原文第 {paragraph} 段</button>}
                  </li>)}</ul>
                </details>}
                {!onSaveVideoAnswer && turn.status === "ready" && <a className="note-action" href={`#/notes/from-question/${resourceId}/${turn.id}`}>整理为笔记</a>}
              </>}
            </li>
          );
        })}
      </ol>
      {next && <button type="button" disabled={busy} onClick={() => void perform(async () => {
        const { body } = await api.questions(resourceId, next);
        setOlder((previous) => [...previous, ...body.turns]);
        setOlderCursor(body.nextCursor);
      })}>加载更早的问题</button>}
    </section>
  );
}

function pending(turn: QuestionTurn) {
  return turn.status === "queued" || turn.status === "running";
}
