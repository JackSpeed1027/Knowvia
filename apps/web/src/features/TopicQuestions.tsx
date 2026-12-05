import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthRequestError } from "../services/authApi";
import type { LibraryApi, TopicHistory, TopicOptions, TopicTurn } from "../services/libraryDebugApi";
import { modelFailureMessages, modelProviderLabels } from "../services/modelFeedback";

/** 专题的选源、提交和历史都走正式接口，离开页面不会取消已提交任务。 */
export function TopicQuestions({ api, folderId, folderName, focusedTurnId, onExpired }: {
  api: LibraryApi; folderId: string; folderName?: string; focusedTurnId?: string; onExpired: () => void;
}) {
  const [options, setOptions] = useState<TopicOptions>();
  const [history, setHistory] = useState<TopicHistory>();
  const [older, setOlder] = useState<TopicHistory>();
  const [selected, setSelected] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [revision, setRevision] = useState(0);
  const submitted = useRef<{ key: string; id: string } | null>(null);
  const acting = useRef(false);
  const [focusedTurn, setFocusedTurn] = useState<TopicTurn>();
  const turnHeading = useRef<HTMLHeadingElement>(null);
  const positioned = useRef(false);

  useEffect(() => {
    if (!focusedTurnId) return;
    // 返回草稿来源时，指定回答即使已移出历史首屏也能单独定位。
    let active = true;
    api.topicQuestion(folderId, focusedTurnId)
      .then(({ body }) => { if (active) setFocusedTurn(body); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [api, folderId, focusedTurnId, revision]);

  useEffect(() => {
    let active = true;
    api.topicSources(folderId).then(({ body }) => { if (active) setOptions(body); }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else setLoadError(true);
    });
    return () => { active = false; };
  }, [api, folderId, onExpired, revision]);

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { body } = await api.topicQuestions(folderId);
        if (!active) return;
        setHistory(body);
        if (body.turns.some((turn) => pending(turn) || cooling(turn))) timeout = setTimeout(read, 1500);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
        else setLoadError(true);
      }
    }
    void read();
    return () => { active = false; clearTimeout(timeout); };
  }, [api, folderId, onExpired, revision]);

  function refresh() {
    setLoadError(false);
    setRevision((previous) => previous + 1);
  }

  async function perform(action: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setActionError("");
    try {
      await action();
    } catch (failure) {
      const status = failure instanceof AuthRequestError ? failure.status : 0;
      if (status === 401) onExpired();
      else setActionError(status === 404 ? "有资料已移出专题或正文暂不可用，请刷新后重新选择。"
        : status === 409 ? "资料正文、模型配置或任务状态已变更，请刷新后重试。"
          : status === 400 ? "请选择 2 至 4 篇不同网页，并检查问题长度。" : "暂时无法确认操作结果，可以重试。");
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }

  const turns = [...(history?.turns ?? []),
    ...(older?.turns ?? []).filter((item) => !history?.turns.some((turn) => turn.id === item.id))];
  if (focusedTurn && !turns.some((turn) => turn.id === focusedTurn.id)) turns.unshift(focusedTurn);
  const hasFocusedTurn = turns.some((turn) => turn.id === focusedTurnId);
  useEffect(() => {
    if (!hasFocusedTurn || positioned.current) return;
    turnHeading.current?.focus();
    positioned.current = true;
  }, [hasFocusedTurn]);
  const hasPending = turns.some(pending);
  const selectedOptions = options?.items.filter((item) => selected.includes(item.id)) ?? [];
  const next = older ? older.nextCursor : history?.nextCursor;

  function showTurn(turn: TopicTurn) {
    setHistory((previous) => previous && ({ ...previous,
      turns: [turn, ...previous.turns.filter((item) => item.id !== turn.id)] }));
    refresh();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!options?.configured || !history || hasPending || selectedOptions.length < 2 || !question.trim()) return;
    const ids = selectedOptions.map((item) => item.id);
    const key = JSON.stringify([question.trim(), ids]);
    // 网络中断后重复发送同一问题时沿用请求标识。
    if (submitted.current?.key !== key) submitted.current = { key, id: crypto.randomUUID() };
    const id = submitted.current.id;
    void perform(async () => {
      const { body } = await api.askTopic(folderId, id, question.trim(), ids);
      submitted.current = null;
      setQuestion("");
      showTurn(body);
    });
  }

  return <section className="web-reader resource-questions" aria-label="专题多资料问答">
    <nav aria-label="当前专题"><a href={`#/folders/${folderId}`}>返回专题{folderName ? ` · ${folderName}` : ""}</a></nav>
    {loadError && <p role="alert">无法读取专题资料或问答记录。 <button type="button" onClick={refresh}>刷新</button></p>}
    {actionError && <p role="alert">{actionError} <button type="button" onClick={refresh}>刷新</button></p>}
    {!options && !loadError && <p role="status">正在读取专题资料…</p>}
    {options && <form className="question-composer" onSubmit={submit}>
      <fieldset className="topic-question-sources">
        <legend>选择 2 至 4 篇网页</legend>
        {options.items.length < 2 && <p className="resource-meta">需要至少两篇正文已就绪的网页。</p>}
        {options.items.map(({ id, title }) => <label key={id}>
          <input type="checkbox" checked={selected.includes(id)} disabled={busy || (selectedOptions.length >= 4 && !selected.includes(id))}
            onChange={(event) => setSelected((previous) => event.target.checked ? [...previous, id] : previous.filter((item) => item !== id))} />
          <span>{title}</span>
        </label>)}
      </fieldset>
      {options.hasMore && <p className="resource-meta">这里显示最近收藏的 100 篇已就绪网页。</p>}
      <p className="resource-meta">已选 {selectedOptions.length} 篇。提交后会将这些网页的有限正文和问题发送给配置的模型。</p>
      <label htmlFor="topic-question">你的问题</label>
      <textarea id="topic-question" rows={3} maxLength={600} value={question} readOnly={busy}
        onChange={(event) => setQuestion(event.target.value)} />
      <div className="bar">
        <button className="primary" type="submit" disabled={busy || hasPending || !history || !options.configured
          || selectedOptions.length < 2 || !question.trim()}>{busy ? "处理中…" : "发送问题"}</button>
        {!options.configured && <a href="#/settings">配置 AI 模型</a>}
      </div>
    </form>}
    <h2>问答记录</h2>
    {history && turns.length === 0 && <p className="resource-meta">此专题还没有问答。</p>}
    <ol className="question-turns">
      {turns.map((turn) => <li key={turn.id} className="question-turn">
        <h3 tabIndex={-1} ref={turn.id === focusedTurnId ? turnHeading : undefined}>{turn.question}</h3>
        <p className="resource-meta">{turn.sources.map((source) => source.title).join(" · ")}</p>
        <p className="resource-meta">{modelProviderLabels[turn.provider] ?? turn.provider} · {turn.model}</p>
        {pending(turn) && <p role="status">{turn.status === "queued" ? "已排队" : "正在等待模型并核验引文"}。离开页面后会继续处理。</p>}
        {turn.status === "failed" && <div>
          <p role="alert">{turn.errorCode === "content_changed" ? "已选资料的正文或专题归属已变更，请重新提问。"
            : modelFailureMessages[turn.errorCode ?? ""] ?? "这次提问未完成。"}{cooling(turn) && " 等待供应商允许重试。"}</p>
          {turn.retryable && turn.errorCode !== "content_changed" && <button type="button"
            disabled={busy || hasPending || cooling(turn)} onClick={() => void perform(async () =>
              showTurn((await api.retryTopic(folderId, turn.id)).body))}>重试此问题</button>}
        </div>}
        {turn.answer && <>
          {turn.answer.text && <p className="question-answer">{turn.answer.text}</p>}
          {turn.answer.insufficient && <p className="resource-meta">当前可核验的证据不足以支持跨资料比较。</p>}
          {turn.answer.partial && <p className="resource-meta">本次回答依据各篇网页的部分正文。</p>}
          {turn.answer.citations.length > 0 && <details className="question-citations" open>
            <summary>原文依据（{turn.answer.citations.length}）</summary>
            <ul>{turn.answer.citations.map(({ source, paragraph, quote }) => <li key={`${source.resourceId}.${paragraph}.${quote}`}>
              <blockquote>{quote}</blockquote>
              <a href={`#/topic-source/${folderId}/${source.resourceId}/${source.bodyVersion}/${paragraph}`}>{source.title} · 第 {paragraph} 段</a>
            </li>)}</ul>
          </details>}
          {turn.status === "ready" && turn.answer.text && <a className="note-action"
            href={`#/notes/from-topic/${folderId}/${turn.id}`}>整理为笔记</a>}
        </>}
      </li>)}
    </ol>
    {next && <button type="button" disabled={busy} onClick={() => void perform(async () => {
      const { body } = await api.topicQuestions(folderId, next);
      setOlder((previous) => ({ ...body, turns: [...(previous?.turns ?? []), ...body.turns] }));
    })}>加载更早的问题</button>}
  </section>;
}

function pending(turn: TopicTurn) {
  return turn.status === "queued" || turn.status === "running";
}

function cooling(turn: TopicTurn) {
  return turn.retryAt !== null && Date.parse(turn.retryAt) > Date.now();
}
