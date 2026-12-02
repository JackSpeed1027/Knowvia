import { useEffect, useState } from "react";
import type { Classified, LibraryApi } from "../services/libraryDebugApi";
import { WebReader } from "./WebReader";

/** 笔记使用独立来源路由，从同一正式阅读器定位段落。 */
export function NoteSource({ api, resourceId, version, paragraph, noteId }: {
  api: LibraryApi; resourceId: string; version: string; paragraph: number; noteId?: string;
}) {
  const [detail, setDetail] = useState<Classified>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.detail(resourceId).then(({ body }) => { if (active) setDetail(body); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [api, resourceId]);
  return <section className="notes-workspace">
    <p><a href={noteId ? `#/notes/${noteId}` : "#/notes"}>返回笔记</a></p>
    {detail ? <WebReader api={api} resource={detail.resource} classifications={[]} initialSource={{ version, paragraph }} />
      : failed ? <p role="alert">无法读取来源资料。摘录仍可在笔记查看。</p> : <p role="status">正在打开来源…</p>}
  </section>;
}
