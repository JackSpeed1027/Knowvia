import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { AuthRequestError } from "../services/authApi";
import type { NoteApi, NoteDetail, NoteFields, NoteSummary, QuestionNoteDraft, QuestionSource, SavedNote } from "../services/noteApi";
import type { Folder, LibraryApi } from "../services/libraryDebugApi";
import { videoCitationTime } from "../services/videoSource";

const MarkdownNoteEditor = lazy(() => import("./MarkdownNoteEditor"));
const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function WorkspaceNotes({ api, workspaceId, noteId, questionResourceId, questionFolderId, questionTurnId, folderId }: {
  api: NoteApi; workspaceId: string; noteId?: string; questionResourceId?: string; questionFolderId?: string;
  questionTurnId?: string; folderId?: string;
}) {
  const originId = questionFolderId ?? questionResourceId;
  if (originId && questionTurnId) {
    return <QuestionDraft key={`${workspaceId}.${Boolean(questionFolderId)}.${originId}.${questionTurnId}`} api={api}
      workspaceId={workspaceId} originId={originId} turnId={questionTurnId} topic={Boolean(questionFolderId)} />;
  }
  if (folderId) return <NoteList key={folderId} api={api} folderId={folderId} />;
  if (noteId) return <NoteEditor key={noteId} api={api} workspaceId={workspaceId} noteId={noteId} />;
  return <NoteList api={api} />;
}

function NoteList({ api, folderId }: { api: NoteApi; folderId?: string }) {
  const [notes, setNotes] = useState<NoteSummary[]>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    api.list(folderId).then((items) => { if (active) setNotes(items); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [api, folderId, reload]);
  const filtered = notes?.filter((note) => note.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="notes-workspace" aria-label="笔记列表">
    <div className="bar">
      {folderId ? <a href={`#/folders/${folderId}`}>返回专题</a> : <a className="note-action" href="#/notes/new">新建笔记</a>}
      {notes && notes.length > 0 && <label>搜索笔记 <input value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
    </div>
    {error && <p role="alert">暂时无法加载笔记。 <button type="button" onClick={() => { setError(false); setReload((value) => value + 1); }}>重试</button></p>}
    {!notes && !error && <p role="status">正在读取笔记…</p>}
    {filtered?.length === 0 && <p className="resource-meta">{query ? "没有匹配的笔记。"
      : folderId ? "这个专题还没有笔记。可从专题问答整理一篇笔记。" : "还没有笔记。可新建笔记，也可从网页阅读器保存摘录。"}</p>}
    <ul className="note-list">
      {filtered?.map((note) => <li key={note.id}>
        <a href={`#/notes/${note.id}`}>{note.title}</a>
        <time dateTime={note.updatedAt}>{date.format(new Date(note.updatedAt))}</time>
      </li>)}
    </ul>
  </section>;
}

type Draft = NoteFields & { version: number; folderId?: string | null };
const emptyDraft: Draft = { title: "", markdown: "", version: 0 };

/** 先载入已核验的问答引用，再挂载共享编辑器，防止延迟响应覆盖编辑。 */
function QuestionDraft({ api, workspaceId, originId, turnId, topic }: {
  api: NoteApi; workspaceId: string; originId: string; turnId: string; topic: boolean;
}) {
  const [template, setTemplate] = useState<QuestionNoteDraft>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const returnLink = `#/${topic ? "topic" : "question"}/${originId}/${turnId}`;
  useEffect(() => {
    let active = true;
    api.questionDraft(topic ? { folderId: originId, turnId } : { resourceId: originId, turnId })
      .then((loaded) => { if (active) setTemplate(loaded); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [api, originId, turnId, topic, reload]);

  if (template) return <NoteEditor api={api} workspaceId={workspaceId} noteId="new"
    question={{ source: topic ? { folderId: originId, turnId } : { resourceId: originId, turnId }, template, returnLink }} />;
  return <section className="notes-workspace">
    <a href={returnLink}>返回原问答</a>
    {error ? <p role="alert">无法读取问答草稿。 <button type="button" onClick={() => {
      setError(false);
      setReload((value) => value + 1);
    }}>重试</button></p> : <p role="status">正在准备笔记草稿…</p>}
  </section>;
}

/** 视频摘要和回答共用正式 Markdown 编辑器，打开草稿不会创建笔记。 */
export function VideoSourceDraft({ api, workspaceId, source, onReturn }: {
  api: LibraryApi; workspaceId: string; source: QuestionSource; onReturn: () => void;
}) {
  const [data, setData] = useState<{ template: QuestionNoteDraft; folders: Folder[] }>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([api.notes.questionDraft(source), api.folders()]).then(([template, folders]) => {
      if (active) setData({ template, folders: folders.body });
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof AuthRequestError && failure.status === 409
        ? "视频摘要已更新。请返回视频详情，打开最新摘要后再整理。"
        : "无法准备笔记草稿，请重试。");
    });
    return () => { active = false; };
  }, [api, source, revision]);

  if (data) return <NoteEditor api={api.notes} workspaceId={workspaceId} noteId="new"
    question={{ source, template: data.template, returnLink: "#/notes" }}
    video={{ folders: data.folders, onReturn }} />;
  return <section className="notes-workspace">
    <button type="button" onClick={onReturn}>返回视频</button>
    {error ? <p role="alert">{error} <button type="button" onClick={() => {
      setError("");
      setRevision((value) => value + 1);
    }}>重试</button></p> : <p role="status">正在准备笔记草稿…</p>}
  </section>;
}

function sameText(a: NoteFields, b: NoteFields) {
  return a.title === b.title && a.markdown === b.markdown;
}

function readDraft(key: string): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return draft && typeof draft.title === "string" && typeof draft.markdown === "string" &&
      Number.isInteger(draft.version) ? draft : null;
  } catch {
    return null;
  }
}

/** 草稿留在当前标签页。服务器版本冲突时保留草稿，并显示最新正式内容。 */
function NoteEditor({ api, workspaceId, noteId, question, video }: {
  api: NoteApi; workspaceId: string; noteId: string;
  question?: { source: QuestionSource; template: QuestionNoteDraft; returnLink: string };
  video?: { folders: Folder[]; onReturn: () => void };
}) {
  const creating = noteId === "new";
  // 单篇草稿沿用旧的存储键，专题草稿按专题和问答隔离。
  const draftKey = !question ? noteId : "summaryVersion" in question.source
    ? `video-summary.${question.source.resourceId}.${question.source.summaryVersion}`
    : "folderId" in question.source
    ? `topic.${question.source.folderId}.${question.source.turnId}`
    : `question.${question.source.resourceId}.${question.source.turnId}`;
  const storageKey = `knowvia.note.draft.${workspaceId}.${draftKey}`;
  const templateDraft = question ? { title: question.template.title, markdown: question.template.markdown, version: 0 } : emptyDraft;
  const [detail, setDetail] = useState<NoteDetail>();
  const [draft, setDraft] = useState<Draft>(() => readDraft(storageKey) ?? templateDraft);
  const [conflict, setConflict] = useState<SavedNote>();
  const [preview, setPreview] = useState(Boolean(video));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [versions, setVersions] = useState<{ version: number; savedAt: string }[] | null>(null);
  const writing = useRef(false);
  const newId = useRef<string>(crypto.randomUUID());
  const copyId = useRef<string | null>(null);
  const dirty = !sameText(draft, detail?.note ?? templateDraft) || Boolean(video && draft.folderId);
  const folderMissing = Boolean(video && draft.folderId && !video.folders.some(({ id }) => id === draft.folderId));

  useEffect(() => {
    if (creating) return;
    let active = true;
    api.detail(noteId).then((loaded) => {
      if (!active) return;
      setDetail(loaded);
      const local = readDraft(storageKey);
      if (local && !sameText(local, loaded.note)) {
        setDraft(local);
        if (local.version !== loaded.note.version) setConflict(loaded.note);
      } else setDraft(loaded.note);
    }).catch(() => { if (active) setError("无法读取这篇笔记。"); });
    return () => { active = false; };
  }, [api, creating, noteId, reload, storageKey]);

  function change(next: Draft, baseline = detail?.note ?? templateDraft) {
    setDraft(next);
    setMessage("");
    // 同步更新草稿，直接跳去阅读器或刷新也能恢复。
    try {
      if (sameText(next, baseline) && !(video && next.folderId)) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // 存储不可用时仍可在当前编辑视图完成显式保存。
    }
  }

  async function save(copy = false) {
    if (writing.current || !draft.title.trim() || folderMissing || (!copy && conflict)) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      if (copy) copyId.current ??= crypto.randomUUID();
      const fields = { title: draft.title.trim(), markdown: draft.markdown };
      const requestKey = `${storageKey}.request`;
      if (question) {
        // 请求超时后返回或刷新时，继续使用同一 ID，避免重复创建正式笔记。
        try {
          newId.current = sessionStorage.getItem(requestKey) ?? newId.current;
          sessionStorage.setItem(requestKey, newId.current);
        } catch { /* 仍可在当前编辑器重试。 */ }
      }
      const note = question ? await api.saveQuestionDraft(question.source, newId.current, fields, video ? draft.folderId || null : undefined)
        : creating || copy
        ? await api.create(copy ? copyId.current! : newId.current, fields)
        : await api.save(noteId, fields, draft.version);
      if (creating || copy) {
        if (creating) change(note, note);
        if (question) {
          try {
            // 超时的上一次提交可能已经生效。保留重试前追加的编辑，留待用户确认下一次保存。
            if (!sameText(fields, note)) {
              sessionStorage.setItem(`knowvia.note.draft.${workspaceId}.${note.id}`, JSON.stringify({ ...fields, version: note.version }));
            }
            sessionStorage.removeItem(requestKey);
            sessionStorage.removeItem(storageKey);
          } catch { /* 正式笔记已保存。 */ }
        }
        location.hash = `/notes/${note.id}`;
        return;
      }
      setDetail((current) => current && ({ ...current, note }));
      change(note, note);
      setVersions(null);
      setMessage("笔记已保存。");
    } catch (failure) {
      if (!copy && !creating && failure instanceof AuthRequestError && failure.status === 409) {
        const latest = await api.detail(noteId).catch(() => undefined);
        if (latest) {
          setConflict(latest.note);
          setDetail(latest);
        } else setError("已检测到版本冲突。草稿已保留，请刷新后查看最新正式版本。");
      } else setError(video && failure instanceof AuthRequestError && failure.status === 409
        ? "视频来源已更新。当前草稿仍保留，请返回查看最新内容后重试。"
        : "笔记未保存，请重试。");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  if (!creating && !detail) return <section className="notes-workspace">
    <a href="#/notes">返回笔记列表</a>
    {error ? <p role="alert">{error} <button type="button" onClick={() => { setError(""); setReload((value) => value + 1); }}>重试</button></p>
      : <p role="status">正在打开笔记…</p>}
  </section>;

  async function history(before?: number) {
    try {
      const older = await api.versions(noteId, before);
      setVersions((previous) => before ? [...(previous ?? []), ...older] : older);
    } catch {
      setError("无法读取版本记录。");
    }
  }

  return <section className="notes-workspace" data-video-source={video ? "" : undefined} aria-label="笔记编辑">
    <nav aria-label="笔记位置">{video ? <button type="button" onClick={video.onReturn}>返回视频</button>
      : question ? <a href={question.returnLink}>返回原问答</a> : <a href="#/notes">全部笔记</a>}
      <span className="resource-meta"> / {video ? "视频笔记草稿" : question ? "问答笔记草稿" : creating ? "新建" : detail?.note.title}</span>
      {question?.template.folderName && <p className="resource-meta">保存到专题「{question.template.folderName}」</p>}
    </nav>
    {detail?.note.folderId && <a href={`#/notes/in-topic/${detail.note.folderId}`}>查看专题笔记</a>}
    <div className="note-editor-layout">
      <form className="note-editor" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label htmlFor="note-title">标题</label>
        <input id="note-title" value={draft.title} required maxLength={160} readOnly={busy}
          onChange={(event) => change({ ...draft, title: event.target.value })} />
        {video && <label>保存到专题
          <select value={draft.folderId ?? ""} disabled={busy}
            onChange={(event) => change({ ...draft, folderId: event.target.value || null })}>
            <option value="">暂不归类</option>
            {folderMissing && <option value={draft.folderId ?? ""} disabled>原专题已不可用</option>}
            {video.folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}
          </select>
        </label>}
        <div className="bar" aria-label="正文显示方式">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>编辑 Markdown</button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>预览</button>
        </div>
        {preview && <article className="note-markdown markdown-body"><Markdown skipHtml>{draft.markdown}</Markdown>
          {!draft.markdown.trim() && <p className="resource-meta">还没有正文。</p>}</article>}
        {/* 编辑器保持挂载，切换预览不会丢失 CodeMirror 的撤销记录。 */}
        <div className="note-markdown" hidden={preview}>
          <Suspense fallback={<p role="status">正在加载 Markdown 编辑器…</p>}>
            <MarkdownNoteEditor value={draft.markdown} readOnly={busy}
              onChange={(markdown) => change({ ...draft, markdown })} />
          </Suspense>
        </div>
        <div className="bar">
          <button type="submit" className="primary" disabled={busy || folderMissing || !draft.title.trim() || (!dirty && !question) || Boolean(conflict)}>
            {busy ? "正在保存…" : "保存笔记"}
          </button>
          <span className="resource-meta" role="status">{message || (dirty ? "草稿有未保存的修改" : question ? "尚未保存为正式笔记" : detail ? `已保存 · 版本 ${detail.note.version}` : "")}</span>
        </div>
        {error && <p role="alert">{error}</p>}
        {conflict && <section className="note-conflict" aria-label="版本冲突">
          <h3>发现更新的正式版本</h3>
          <p>你的修改仍在编辑区。可以对照最新版本，或将当前草稿另存为新笔记。</p>
          <details open><summary>最新正式版本 {conflict.version}</summary>
            <p><strong>{conflict.title}</strong></p><pre>{conflict.markdown}</pre>
          </details>
          <div className="bar">
            <button type="button" disabled={busy || !draft.title.trim()} onClick={() => void save(true)}>将草稿另存为新笔记</button>
            <button type="button" disabled={busy} onClick={() => {
              if (!window.confirm("要以最新正式版本替换当前标签页的草稿吗？")) return;
              change(conflict, conflict);
              setConflict(undefined);
            }}>使用最新版本</button>
          </div>
        </section>}
      </form>
      {question && <aside className="note-side" aria-label={video ? "视频来源" : "问答来源"}>
        <h2>{video ? "视频来源" : "问答来源"}</h2>
        {question.template.sourceTitle && <p>{question.template.sourceTitle}</p>}
        {question.template.historicalSource && <p className="resource-meta">原问答使用的正文版本已更新或暂不可用，保存时仍会附上原引文。</p>}
        {question.template.citations.map(({ paragraph, quote, sourceTitle, historicalSource, sourceUrl, timestamp }, index) => <article key={index} className="note-excerpt">
          <blockquote>{quote}</blockquote>
          <p className="resource-meta">{sourceTitle && `${sourceTitle} · `}{sourceUrl && timestamp
            ? <a href={sourceUrl} target="_blank" rel="noreferrer">回看 {timestamp} ↗</a> : `第 ${paragraph} 段`}{historicalSource && " · 历史引文"}</p>
        </article>)}
      </aside>}
      {detail && <aside className="note-side" aria-label="原文摘录和版本">
        <h2>原文摘录</h2>
        {detail.excerpts.length === 0 && <p className="resource-meta">从网页阅读器保存的摘录会出现在这里。</p>}
        {detail.excerpts.map((excerpt) => {
          const timestamp = videoCitationTime(excerpt.sourceUrl);
          return <article key={excerpt.id} className="note-excerpt">
          <blockquote>{excerpt.quote}</blockquote>
          <p className="resource-meta">{excerpt.sourceTitle} · 第 {excerpt.paragraph} 段</p>
          {excerpt.currentSource && !timestamp && <a href={`#/source/${excerpt.resourceId}/${excerpt.bodyVersion}/${excerpt.paragraph}/${noteId}`}>查看原文段落</a>}
          {!excerpt.currentSource && <p className="resource-meta">来源正文已更新或暂不可用，保留捕获时的摘录。</p>}
          {excerpt.sourceUrl && <a href={excerpt.sourceUrl} target="_blank" rel="noreferrer">{timestamp
            ? `回看 ${timestamp} ↗`
            : "打开原网页"}</a>}
        </article>;
        })}
        <h2>版本记录</h2>
        {versions === null ? <button type="button" onClick={() => void history()}>查看版本</button> : <ul className="note-versions">
          {versions.map(({ version, savedAt }) => <li key={version}>
            <button type="button" disabled={busy || version === detail.note.version || Boolean(conflict)} onClick={() => {
              if (dirty && !window.confirm("要用这个历史版本替换当前草稿吗？正式笔记仍需手动保存。")) return;
              setBusy(true);
              void api.version(noteId, version).then((snapshot) => {
                change({ ...snapshot, version: detail.note.version });
                setPreview(false);
              }).catch(() => setError("无法读取这个版本。")).finally(() => setBusy(false));
            }}>版本 {version}{version === detail.note.version ? "（当前）" : " · 载入为草稿"}</button>
            <time dateTime={savedAt}>{date.format(new Date(savedAt))}</time>
          </li>)}
          {versions.length > 0 && versions.length % 50 === 0 && <li><button type="button" onClick={() => void history(versions.at(-1)?.version)}>加载更早版本</button></li>}
        </ul>}
      </aside>}
    </div>
  </section>;
}
