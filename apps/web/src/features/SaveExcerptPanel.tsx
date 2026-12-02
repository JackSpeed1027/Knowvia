import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthRequestError } from "../services/authApi";
import type { NoteApi, NoteSummary } from "../services/noteApi";
import type { QuestionSelection } from "../services/libraryDebugApi";

/** 冻结选段及正文版本。成功后留在阅读器，用户可按需打开目标笔记。 */
export function SaveExcerptPanel({ api, resourceId, bodyVersion, selection, sourceTitle, onClose }: {
  api: NoteApi; resourceId: string; bodyVersion: string;
  selection: QuestionSelection; sourceTitle: string; onClose: () => void;
}) {
  const [notes, setNotes] = useState<NoteSummary[]>();
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [noteId, setNoteId] = useState("");
  const [title, setTitle] = useState(sourceTitle.slice(0, 160));
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const submitKey = useRef<{ signature: string; id: string } | null>(null);
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    api.list().then((items) => { if (active) setNotes(items); }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [api, reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const target = mode === "existing" ? noteId : null;
    if (mode === "existing" && !target) return;
    const signature = JSON.stringify([target, title.trim()]);
    if (submitKey.current?.signature !== signature) submitKey.current = { signature, id: crypto.randomUUID() };
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      setSaved(await api.capture(resourceId, {
        id: submitKey.current.id, noteId: target, newTitle: title.trim(),
        bodyVersion, paragraph: selection.paragraph, quote: selection.text,
      }));
    } catch (failure) {
      setError(failure instanceof AuthRequestError && failure.status === 409
        ? "正文可能已更新，请返回阅读器刷新并重新选段。" : "保存未完成，请重试。");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const matchingNotes = notes?.filter((note) => note.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return (
    <section className="excerpt-capture" aria-label="保存摘录">
      <h3>保存摘录</h3>
      <p className="resource-meta">{sourceTitle} · 第 {selection.paragraph} 段</p>
      <blockquote>{selection.text}</blockquote>
      {saved ? <>
        <p role="status">摘录已保存。</p>
        <div className="bar"><button type="button" autoFocus onClick={onClose}>继续阅读</button><a href={`#/notes/${saved}`}>打开笔记</a></div>
      </> : <form className="real-workspace-form" onSubmit={save}>
        <fieldset className="excerpt-target">
          <legend>保存到</legend>
          <label><input type="radio" name="excerpt-target" checked={mode === "new"} disabled={busy} onChange={() => setMode("new")} />新建笔记</label>
          <label><input type="radio" name="excerpt-target" checked={mode === "existing"} disabled={busy} onChange={() => setMode("existing")} />已有笔记</label>
        </fieldset>
        {mode === "new" ? <label>笔记标题<input required autoFocus value={title} maxLength={160}
          disabled={busy} onChange={(event) => setTitle(event.target.value)} /></label> : <>
          {loadError && <p role="alert">无法读取笔记列表。 <button type="button" onClick={() => { setLoadError(false); setReload((value) => value + 1); }}>重试</button></p>}
          {!notes && !loadError && <p role="status">正在查找笔记…</p>}
          {notes && <><label>查找笔记<input value={query} disabled={busy}
            onChange={(event) => { setQuery(event.target.value); setNoteId(""); }} /></label>
            <label>目标笔记<select value={noteId} required disabled={busy} onChange={(event) => setNoteId(event.target.value)}>
              <option value="">{matchingNotes?.length ? "请选择笔记" : "没有匹配的笔记"}</option>
              {matchingNotes?.map((note) => <option key={note.id} value={note.id}>{note.title}</option>)}
            </select></label></>}
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          <button type="submit" className="primary" disabled={busy || (mode === "existing" ? !noteId : !title.trim())}>{busy ? "正在保存…" : "保存摘录"}</button>
          <button type="button" disabled={busy} onClick={onClose}>取消</button>
        </div>
      </form>}
    </section>
  );
}
