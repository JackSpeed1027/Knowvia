import { SearchBox, ViewSwitch } from "../components/Browse";
import { relations } from "../services/knowledge";
import { useState } from "react";
import { Folder, ChevronDown } from "lucide-react";
import { go, IconTile, Empty, notify, Section } from "../components/shared";
import { completeOrganization, isInInbox, returnToInbox, update, uid, useWorkspace } from "../services/workspace";
export function Library({
  page,
  id = "",
  open,
}: {
  page: string;
  id?: string;
  open: () => void;
}) {
  const s = useWorkspace(),
    [q, Q] = useState(""),
    [type, T] = useState(""),
    [status, P] = useState(""),
    [ai, setAi] = useState(""),
    [folder, F] = useState(""),
    [tag, G] = useState(""),
    [cards, C] = useState(false),
    [sort, O] = useState(false),
    [selected, S] = useState<string[]>([]),
    [dest, D] = useState(""),
    [label, L] = useState("");
  const current = s.folders.find((f) => f.id === id);
  const items = s.resources
    .filter(
      (r) =>
        (page !== "inbox" || isInInbox(r)) &&
        (!id || r.folders.includes(id)) &&
        r.title.toLowerCase().includes(q.toLowerCase()) &&
        (!type || type === r.type) &&
        (!status || r.parse === status) &&
        (!ai || r.ai === ai) &&
        (!tag || r.tags.includes(tag)) &&
        (!folder || r.folders.includes(folder)),
    )
    .sort((a, b) =>
      sort ? a.title.localeCompare(b.title) : b.date.localeCompare(a.date),
    );
  const visibleSelected = items
    .filter((r) => selected.includes(r.id))
    .map((r) => r.id);
  function complete(ids: string[], destination?: string) {
    const count = completeOrganization(ids, destination);
    S([]);
    notify(`已完成整理，共 ${count} 项资料`);
  }
  function action(ids: string[], op: string) {
    update((v) =>
      v.resources
        .filter((r) => ids.includes(r.id))
        .forEach((r) => {
          if (op === "解析") {
            r.parse = "正在解析";
            r.ai = "等待处理";
          }
          if (op === "分析") r.ai = "正在分析";
          if (op === "移动") r.folders = [dest];
          if (op === "加入") r.folders = [...new Set([...r.folders, dest])];
          if (op === "标签") {
            r.tags = [...new Set([...r.tags, label])];
            if (!v.tags.includes(label)) v.tags.push(label);
          }
        }),
    );
    notify("已更新所选资料");
    S([]);
  }
  function filter(
    name: string,
    v: string,
    set: (x: string) => void,
    opts: string[],
  ) {
    return (
      <select aria-label={name} value={v} onChange={(e) => set(e.target.value)}>
        <option value="">{name}</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  return (
    <>
      <header>
        <h1>
          {current?.title || (page === "inbox" ? "信息收件箱" : "全部资料")}
        </h1>
        <button className="primary" onClick={open}>
          ＋ 导入资料
        </button>
      </header>
      {current && (
        <Section title="专题工作空间">
          <div className="bar">
            {[
              ...new Set(
                s.resources
                  .filter((r) => r.folders.includes(id))
                  .flatMap((r) => r.tags),
              ),
            ].map((t) => (
              <button className="pill" key={t} onClick={() => G(t)}>
                {t}
              </button>
            ))}
          </div>
          {relations
            .filter((link) =>
              s.resources.some(
                (r) => r.id === link.source && r.folders.includes(id),
              ),
            )
            .map((link) => (
              <button
                className="row"
                key={link.target}
                onClick={() => go("resource/" + link.target)}
              >
                关联阅读 ·{" "}
                {s.resources.find((r) => r.id === link.target)?.title}
                <small>{link.reason}</small>
              </button>
            ))}
          <p>在「{current.title}」中整理资料、阅读笔记并开展研究。</p>
          <button onClick={() => go("agent/" + id)}>打开专题 Agent</button>
          {s.folders
            .filter((f) => f.parent === id)
            .map((f) => (
              <button key={f.id} onClick={() => go("folder/" + f.id)}>
                {f.title}
              </button>
            ))}
          {s.notes
            .filter((n) => n.folder === id)
            .map((n) => (
              <button key={n.id} onClick={() => go("note/" + n.id)}>
                {n.title}
              </button>
            ))}
        </Section>
      )}
      <section className="card resource-browser">
        <div className="browse-bar">
          <SearchBox placeholder="搜索资料…" value={q} set={Q} />
          <ViewSwitch cards={cards} change={C} />
          <select
            aria-label="资料排序"
            value={sort ? "title" : "recent"}
            onChange={(e) => O(e.target.value === "title")}
          >
            <option value="recent">最近导入</option>
            <option value="title">标题顺序</option>
          </select>
        </div>
        <div className="filter-line">
          {filter("类型", type, T, [
            ...new Set(s.resources.map((r) => r.type)),
          ])}
          {filter("解析状态", status, P, [
            "等待处理",
            "正在解析",

            "已完成",
            "部分解析",
            "解析失败",
          ])}
          {filter("AI 状态", ai, setAi, ["等待处理", "正在分析", "已完成"])}
          {filter("标签", tag, G, s.tags)}
          <select
            aria-label="专题"
            value={folder}
            onChange={(e) => F(e.target.value)}
          >
            <option value="">全部专题</option>
            {s.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          {(q || type || status || ai || folder || tag) && (
            <button
              className="link"
              onClick={() => {
                Q("");
                T("");
                P("");
                setAi("");
                F("");
                G("");
                S([]);
              }}
            >
              清除筛选
            </button>
          )}
        </div>
        <div className="bar">
          <label>
            <input
              type="checkbox"
              checked={
                !!items.length && items.every((r) => selected.includes(r.id))
              }
              onChange={(e) =>
                S(e.target.checked ? items.map((r) => r.id) : [])
              }
            />{" "}
            全选
          </label>
          <small>{items.length} 项资料</small>
        </div>
        {visibleSelected.length > 0 && (
          <div className="bar">
            <button onClick={() => action(visibleSelected, "解析")}>
              重新解析
            </button>
            <select
              aria-label="目标专题"
              value={dest}
              onChange={(e) => D(e.target.value)}
            >
              <option value="">选择目标专题</option>
              {s.folders.map((f) => (
                <option value={f.id} key={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
            {page === "inbox" && <>
              <button onClick={() => complete(visibleSelected)}>确认整理（{visibleSelected.length} 项）</button>
              <button disabled={!dest} onClick={() => complete(visibleSelected, dest)}>移入专题并完成整理（{visibleSelected.length} 项）</button>
            </>}
            {["移动", "加入"].map((op) => (
              <button
                disabled={!dest}
                key={op}
                onClick={() => action(visibleSelected, op)}
              >
                {op}专题
              </button>
            ))}
            <input
              placeholder="标签名"
              value={label}
              onChange={(e) => L(e.target.value.trim())}
            />
            <button
              disabled={!label}
              onClick={() => action(visibleSelected, "标签")}
            >
              添加标签
            </button>
          </div>
        )}
        <div className={cards ? "resource-grid" : "resource-list"}>
          {items.map((r) => (
            <article className="entry" key={r.id}>
              <input
                aria-label={"选择 " + r.title}
                type="checkbox"
                checked={selected.includes(r.id)}
                onChange={(e) =>
                  S(
                    e.target.checked
                      ? [...selected, r.id]
                      : selected.filter((x) => x !== r.id),
                  )
                }
              />
              <IconTile type={r.type} />
              <div className="grow">
                <button
                  className="title"
                  onClick={() => go("resource/" + r.id)}
                >
                  {r.title}
                </button>
                <small>
                  {[
                    r.type,
                    r.author,
                    r.date,
                    ...r.folders.map(
                      (id) => s.folders.find((f) => f.id === id)?.title,
                    ),
                    ...r.tags,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {cards && <p className="snippet">{r.summary}</p>}
              </div>
              <div className="states">
                <span className="pill" data-status={r.parse}>
                  {r.parse}
                </span>{" "}
                <span className="pill" data-status={r.ai}>
                  AI {r.ai}
                </span>
                {r.parse === "解析失败" && (
                  <small>模拟来源超时，可重新解析。</small>
                )}
              </div>
              <details>
                <summary>操作</summary>
                {isInInbox(r) ? <>
                  <button onClick={() => complete([r.id])}>确认整理</button>
                  {!r.folders.length && !r.tags.length &&
                    <button onClick={() => complete([r.id])}>无需分类，完成整理</button>}
                </> : <button onClick={() => {
                  returnToInbox(r.id);
                  notify("已放回信息收件箱");
                }}>放回收件箱</button>}
                <button onClick={() => action([r.id], "解析")}>重新解析</button>
                <button
                  disabled={r.parse !== "已完成"}
                  onClick={() => action([r.id], "分析")}
                >
                  AI 分析
                </button>
              </details>
            </article>
          ))}
        </div>
        {!items.length && <Empty />}
      </section>
    </>
  );
}
export function Folders() {
  const s = useWorkspace(),
    [query, Q] = useState(""),
    [name, N] = useState(""),
    [parent, P] = useState(""),
    [closed, C] = useState<string[]>([]);
  function tree(pid: string, level: number): React.ReactNode {
    return s.folders
      .filter((f) =>
        query
          ? f.title.toLowerCase().includes(query.toLowerCase())
          : f.parent === pid,
      )
      .map((f) => (
        <div key={f.id}>
          <div className="bar" style={{ paddingLeft: level * 16 }}>
            <button
              aria-label="展开或折叠"
              onClick={() =>
                C(
                  closed.includes(f.id)
                    ? closed.filter((x) => x !== f.id)
                    : [...closed, f.id],
                )
              }
            >
              <ChevronDown size={14} />
            </button>
            <button className="title" onClick={() => go("folder/" + f.id)}>
              <Folder size={16} />
              {f.title}
            </button>
            <button
              onClick={() => {
                const n = prompt("新名称", f.title)?.trim();
                if (n)
                  update((v) => {
                    v.folders.find((x) => x.id === f.id)!.title = n;
                  });
              }}
            >
              重命名
            </button>
            <button
              onClick={() => {
                if (
                  confirm(
                    "删除此模拟专题？子专题将移至上一级，保留资料和笔记。",
                  )
                )
                  update((v) => {
                    v.folders = v.folders.filter((x) => x.id !== f.id);
                    v.folders.forEach((x) => {
                      if (x.parent === f.id) x.parent = f.parent;
                    });
                    v.resources.forEach(
                      (r) => (r.folders = r.folders.filter((x) => x !== f.id)),
                    );
                    v.notes.forEach((n) => {
                      if (n.folder === f.id) n.folder = f.parent;
                    });
                  });
              }}
            >
              删除
            </button>
          </div>
          {!query && !closed.includes(f.id) && tree(f.id, level + 1)}
        </div>
      ));
  }
  return (
    <>
      <h1>文件夹与专题</h1>
      <section className="card">
        <div className="bar">
          <input
            placeholder="搜索文件夹"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <input
            value={name}
            onChange={(e) => N(e.target.value)}
            placeholder="新专题名称"
          />
          <select value={parent} onChange={(e) => P(e.target.value)}>
            <option value="">根目录</option>
            {s.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          <button
            disabled={!name.trim()}
            onClick={() => {
              update((v) =>
                v.folders.push({ id: uid(), title: name.trim(), parent }),
              );
              N("");
            }}
          >
            创建文件夹
          </button>
        </div>
        {tree("", 0)}
        <h2>标签管理</h2>
        <div className="bar">
          {s.tags.map((tag) => (
            <button
              key={tag}
              onClick={() => {
                const next = prompt("重命名标签", tag)?.trim();
                if (next && next !== tag)
                  update((v) => {
                    v.tags = [
                      ...new Set(v.tags.map((t) => (t === tag ? next : t))),
                    ];
                    for (const item of [...v.notes, ...v.resources])
                      item.tags = [
                        ...new Set(
                          item.tags.map((t) => (t === tag ? next : t)),
                        ),
                      ];
                  });
              }}
            >
              {tag}
            </button>
          ))}
          <button
            onClick={() => {
              const t = prompt("新标签名称")?.trim();
              if (t && !s.tags.includes(t)) update((v) => v.tags.push(t));
            }}
          >
            ＋ 新标签
          </button>
        </div>
      </section>
    </>
  );
}
