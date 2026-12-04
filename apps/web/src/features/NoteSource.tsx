import { useEffect, useState } from "react";
import type { Classified, LibraryApi } from "../services/libraryDebugApi";
import { WebReader } from "./WebReader";

/** 来源和搜索深链复用正式阅读器，保留各入口的返回位置。 */
export function NoteSource({ api, resourceId, version, paragraph, noteId, questionId, searchHref, topicId }: {
  api: LibraryApi; resourceId: string; version?: string; paragraph?: number; noteId?: string; questionId?: string;
  searchHref?: string;
  topicId?: string;
}) {
  const [detail, setDetail] = useState<Classified>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.detail(resourceId).then(({ body }) => { if (active) setDetail(body); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [api, resourceId]);
  return <section className="notes-workspace">
    <p>{topicId ? <a href={`#/topic/${topicId}`}>返回专题问答</a>
      : searchHref ? <a href={searchHref}>返回搜索结果</a>
      : questionId ? <a href={`#/notes/from-question/${resourceId}/${questionId}`}>返回笔记草稿</a>
      : <a href={noteId ? `#/notes/${noteId}` : "#/notes"}>返回笔记</a>}</p>
    {detail ? <WebReader api={api} resource={detail.resource} classifications={[]} initialQuestionId={questionId}
      initialSource={version && paragraph !== undefined ? { version, paragraph } : undefined} />
      : failed ? <p role="alert">无法读取来源资料。</p> : <p role="status">正在打开来源…</p>}
  </section>;
}
