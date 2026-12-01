import { useState } from "react";
import { FileText, Folder, Link2 } from "lucide-react";
import { Picker, SearchBox, ViewSwitch } from "../components/Browse";
import { useWorkspace } from "../services/workspace";
import { go, Empty } from "../components/shared";
import { lineage } from "../services/exportPaths";
export function Notes() {
  const s = useWorkspace();
  const [query, search] = useState(""),
    [tags, setTags] = useState<string[]>([]),
    [folder, setFolder] = useState(""),
    [picker, open] = useState(""),
    [sort, order] = useState("最近修改"),
    [cards, view] = useState(true);
  const tagNames = [
    ...new Set([...s.tags, ...s.notes.flatMap((n) => n.tags)]),
  ].filter(Boolean);
  const count = (t: string) => s.notes.filter((n) => n.tags.includes(t)).length;
  const frequent = tagNames.sort((a, b) => count(b) - count(a)).slice(0, 4);
  const folders = s.folders
    .map((f) => ({
      id: f.id,
      label: lineage(s.folders, f.id)
        .map((x) => x.title)
        .join(" / "),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const toggle = (t: string) =>
    setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]);
  const items = s.notes
    .filter(
      (n) =>
        (n.title + n.body).toLowerCase().includes(query.trim().toLowerCase()) &&
        (!folder || n.folder === folder) &&
        (!tags.length || tags.some((t) => n.tags.includes(t))),
    )
    .sort((a, b) =>
      sort === "标题顺序"
        ? a.title.localeCompare(b.title)
        : b.date.localeCompare(a.date),
    );
  const clear = () => {
    search("");
    setTags([]);
    setFolder("");
  };
  return (
    <>
      <header>
        <h1>笔记中心</h1>
        <button className="primary" onClick={() => go("note/new")}>
          ＋ 新建笔记
        </button>
      </header>
      <section className="browse-controls">
        <div className="browse-bar">
          <SearchBox placeholder="搜索笔记" value={query} set={search} />
          <button onClick={() => open("专题")}>
            <Folder size={15} />
            专题
          </button>
          <select
            aria-label="笔记排序"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option>最近修改</option>
            <option>标题顺序</option>
          </select>
          <ViewSwitch cards={cards} change={view} />
        </div>
        <div className="filter-line">
          <small>常用标签</small>
          {frequent.map((t) => (
            <button
              key={t}
              className="chip"
              aria-pressed={tags.includes(t)}
              onClick={() => toggle(t)}
            >
              {t}
            </button>
          ))}
          <button className="link" onClick={() => open("标签")}>
            更多标签
          </button>
        </div>
        {(query || folder || tags.length > 0) && (
          <div className="filter-line">
            <small>已选条件</small>
            {query && <button onClick={() => search("")}>{query} ×</button>}
            {folder && (
              <button onClick={() => setFolder("")}>
                {folders.find((f) => f.id === folder)?.label} ×
              </button>
            )}
            {tags.map((t) => (
              <button key={t} onClick={() => toggle(t)}>
                {t} ×
              </button>
            ))}
            <button className="link" onClick={clear}>
              清除筛选
            </button>
          </div>
        )}
      </section>
      <small className="result-count">{items.length} 篇笔记</small>
      <div className={cards ? "note-grid" : "note-list"}>
        {items.map((n) => (
          <button
            className="note-item"
            key={n.id}
            onClick={() => go("note/" + n.id)}
          >
            <div className="note-meta">
              <FileText size={16} />
              {s.folders.find((f) => f.id === n.folder)?.title || "未归类"}
            </div>
            <h2>{n.title}</h2>
            {cards && <p>{n.body.replace(/^[#>* -]+/gm, "").trim()}</p>}
            <div className="note-meta">
              {n.tags
                .filter(Boolean)
                .slice(0, 3)
                .map((t) => (
                  <span className="chip" key={t}>
                    {t}
                  </span>
                ))}
              <time>{n.date}</time>
            </div>
            {cards && n.source && (
              <small className="source-line">
                <Link2 size={13} />
                {s.resources.find((r) => r.id === n.source)?.title}
              </small>
            )}
          </button>
        ))}
      </div>
      {!items.length && <Empty />}
      {picker && (
        <Picker
          title={picker}
          options={
            picker === "专题"
              ? folders
              : tagNames.map((id) => ({ id, label: id }))
          }
          chosen={picker === "专题" ? [folder] : tags}
          toggle={
            picker === "专题"
              ? (id) => {
                  setFolder(folder === id ? "" : id);
                  open("");
                }
              : toggle
          }
          close={() => open("")}
        />
      )}
    </>
  );
}
