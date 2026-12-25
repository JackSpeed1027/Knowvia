import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { EmptyState, InlineNotice, LoadingBlock, PageHeader } from "../components/WorkspaceUI";
import { AuthRequestError } from "../services/authApi";
import { workspaceError, type Classified, type Folder, type LibraryApi, type Tag } from "../services/libraryDebugApi";
import { ResourceClassificationDialog } from "./ResourceClassificationDialog";
import { resourceDisplayTitle, sourceHost, WebReader } from "./WebReader";
import { detailReturnHref } from "../services/workspaceNavigation";

/** 独立资料详情承接列表、搜索与阅读深链，避免概览、阅读和提问都挤在列表弹窗内。 */
export function WorkspaceResourceDetail({ api, resourceId, folders, tags, returnHref, onExpired }: {
  api: LibraryApi;
  resourceId: string;
  folders: Folder[];
  tags: Tag[];
  returnHref: string;
  onExpired: () => void;
}) {
  const [detail, setDetail] = useState<Classified>();
  const [extractedTitle, setExtractedTitle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const back = detailReturnHref(returnHref);

  useEffect(() => {
    let active = true;
    api.detail(resourceId).then(({ body }) => {
      if (!active) return;
      // run<T> 只是编译期类型断言；响应缺少 resource 时按加载失败处理，避免渲染阶段白屏。
      if (!body?.resource) { setError("资料详情数据不完整，请稍后重试。"); setDetail(undefined); return; }
      setDetail(body); setError("");
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else setError(workspaceError(failure));
    });
    return () => { active = false; };
  }, [api, resourceId, revision, onExpired]);

  const ready = detail?.resource ? detail : undefined;
  const title = ready ? resourceDisplayTitle(ready.resource, extractedTitle) : "资料详情";
  return <div className="resource-detail-page">
    <nav className="detail-back-link" aria-label="返回"><a href={back}><ArrowLeft size={16} />返回上一页</a></nav>
    <PageHeader title={title} eyebrow="网页资料" description={ready ? sourceHost(ready.resource.url) : undefined} />
    {notice && <InlineNotice tone="success">{notice}</InlineNotice>}
    {error ? <EmptyState title="暂时无法打开资料" description={error} action={<div className="bar">
      <button type="button" onClick={() => { setError(""); setRevision((value) => value + 1); }}>重试</button>
      <a className="button-like" href={back}>返回资料列表</a>
    </div>} /> : !ready ? <LoadingBlock rows={4} label="正在读取资料详情" /> : <>
      <WebReader resource={ready.resource} api={api} hideOverviewHeading onTitleChange={setExtractedTitle}
        classifications={[
          ...folders.filter((folder) => ready.folderIds.includes(folder.id)).map((folder) => folder.name),
          ...tags.filter((tag) => ready.tagIds.includes(tag.id)).map((tag) => tag.name),
        ]} onEdit={() => { setNotice(""); setEditing(true); }} />
    </>}
    {editing && ready && <ResourceClassificationDialog key={ready.resource.version} item={ready} api={api}
      folders={folders} tags={tags} onClose={() => setEditing(false)} onSaved={(saved) => {
        setDetail(saved); setEditing(false); setNotice("资料分类已保存。");
      }} />}
  </div>;
}
