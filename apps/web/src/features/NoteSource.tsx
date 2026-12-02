import { useEffect, useState } from "react";
import type { Classified, LibraryApi } from "../services/libraryDebugApi";
import { WebReader } from "./WebReader";

/** 来源深链复用正式阅读器，可定位摘录段落或打开指定的历史问答。 */
export function NoteSource({ api, resourceId, version, paragraph, noteId, questionId }: {
  api: LibraryApi; resourceId: string; version?: string; paragraph?: number; noteId?: string; questionId?: string;
}) {
  const [detail, setDetail] = useState<Classified>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.detail(resourceId).then(({ body }) => { if (active) setDetail(body); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [api, resourceId]);
  return <section className="notes-workspace">
    <p>{questionId ? <a href={`#/notes/from-question/${resourceId}/${questionId}`}>返回笔记草稿</a>
      : <a href={noteId ? `#/notes/${noteId}` : "#/notes"}>返回笔记</a>}</p>
    {detail ? <WebReader api={api} resource={detail.resource} classifications={[]} initialQuestionId={questionId}
      initialSource={version && paragraph !== undefined ? { version, paragraph } : undefined} />
      : failed ? <p role="alert">无法读取来源资料。</p> : <p role="status">正在打开来源…</p>}
  </section>;
}
