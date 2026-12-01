import { ExportDialog } from "./ExportDialog";
import { relations, assessments } from "../services/knowledge";
import { useState } from "react";
import Markdown from "react-markdown";
import { useWorkspace, update, appendExcerpt } from "../services/workspace";
import { Section, go, IconTile, notify, Empty } from "../components/shared";
import { draftFrom } from "./Notes";
export function ResourceView({ id, reader }: { id: string; reader: boolean }) {
  const s = useWorkspace(),
    r = s.resources.find((x) => x.id === id),
    [page, P] = useState(1),
    [zoom, Z] = useState(100),
    [selection, setSelection] = useState({ text: "", location: "" }),
    [annotationsOpen,openAnnotations]=useState(false),
    [comment, C] = useState(""),
    [target, T] = useState(""),
    [exp, E] = useState(false);
  if (!r) return <Empty />;
  const assessment = assessments[r.type] || assessments.文档;
  const related = relations.filter((x) => x.source === id);
  const loc =
    r.type === "视频"
      ? ["00:00", "03:20", "08:40"][page - 1]
      : r.type === "PDF"
        ? "第 " + page + " 页"
        : "段落 " + page;
  const sel = selection.text;
  const excerpt =
    "> " + sel + "\n\n来源：" + r.title + " · " + selection.location;
  function captureSelection() {
    const text = window.getSelection()?.toString();
    if (text) {setSelection({ text, location: loc });openAnnotations(true)}
  }
  const chapters = ["概览", "机制分析", "实践记录"];
  const passages = [
    r.summary,
    "围绕「" + r.title + "」，比较输入、处理步骤与输出之间的关系。",
    "练习：设计一个最小示例，记录预期行为，再比较实际观察。",
  ];
  const highlights = s.annotations.filter(
    (a) => a.id === id && a.location === loc && a.text,
  );
  function highlight(text: string) {
    const pieces: { text: string; marked: boolean }[] = [];
    let rest = text;
    while (rest) {
      const match = highlights
        .filter((a) => rest.includes(a.text))
        .sort((a, b) => rest.indexOf(a.text) - rest.indexOf(b.text))[0];
      if (!match) {
        pieces.push({ text: rest, marked: false });
        break;
      }
      const offset = rest.indexOf(match.text);
      pieces.push(
        { text: rest.slice(0, offset), marked: false },
        { text: match.text, marked: true },
      );
      rest = rest.slice(offset + match.text.length);
    }
    return pieces.map((p, i) =>
      p.marked ? <mark key={i}>{p.text}</mark> : p.text,
    );
  }
  const ask = () =>
    window.dispatchEvent(
      new CustomEvent("knowvia-context", {
        detail: { selection: sel, location: selection.location },
      }),
    );
  const newNote = () =>
    draftFrom(
      r.title + " · 摘记",
      sel ? excerpt : r.summary,
      r.id,
      r.folders[0] || "",
    );
  return (
    <div className="study-detail">
      <div className="identity">
        <IconTile type={r.type} />
        <small>
          {r.type}　 /　{s.folders.find((f) => f.id === r.folders[0])?.title || "收件箱"}
        </small>
      </div>
      <h1>{r.title}</h1>
      <p>
        {r.author}　·　{r.date}　·　{r.tags.join(" / ")}
      </p>
      <div className="bar">
        <button
          className="primary"
          onClick={() => go((reader ? "resource/" : "reader/") + id)}
        >
          {reader ? "资料详情" : "进入阅读器"}
        </button>
        <button onClick={ask}>询问 Agent</button>
        <details className="study-tools"><summary>更多操作</summary><div className="bar"><button onClick={newNote}>生成笔记草稿</button>
        <button
          onClick={() =>
            update((v) => {
              v.resources.find((x) => x.id === id)!.fav = !r.fav;
            })
          }
        >
          {r.fav ? "取消收藏" : "收藏"}
        </button>
        {r.url && (
          <a href={r.url} target="_blank" rel="noreferrer">
            查看原始链接 ↗
          </a>
        )}
        <button onClick={() => E(true)}>导出</button></div></details>
      </div>
      {exp && (
        <ExportDialog
          item={{ id, title: r.title, folder: r.folders[0] }}
          body={r.summary}
          close={() => E(false)}
        />
      )}
      {reader ? (
        <>
          <Section title={r.type + "阅读器 · 示例内容"}>
            <div className="bar">
              {[1, 2, 3].map((i) => (
                <button
                  className={i === page ? "active" : ""}
                  key={i}
                  onClick={() => P(i)}
                >
                  {r.type === "视频"
                    ? ["00:00", "03:20", "08:40"][i - 1]
                    : r.type === "PDF"
                      ? "第 " + i + " 页"
                      : ["概览", "机制", "实践"][i - 1]}
                </button>
              ))}
              {r.type === "PDF" && (
                <button onClick={() => Z(zoom === 150 ? 100 : zoom + 25)}>
                  缩放 {zoom}%
                </button>
              )}
            </div>
            {r.type === "视频" && (
              <>
                <div className="player">▷　模拟播放定位　{loc}</div>
                <details>
                  <summary>章节与模拟字幕</summary>
                  {passages.map((line, i) => (
                    <button className="row" key={line} onClick={() => P(i + 1)}>
                      <b>{["00:00", "03:20", "08:40"][i]}</b>
                      {chapters[i]} · {line}
                    </button>
                  ))}
                </details>
              </>
            )}
            <article
              className="paper"
              style={{ fontSize: zoom + "%" }}
              onMouseUp={captureSelection}
              onTouchEnd={captureSelection}
            >
              <Markdown
                components={{
                  p: ({ children }) => (
                    <p>
                      {typeof children === "string"
                        ? highlight(children)
                        : children}
                    </p>
                  ),
                }}
              >
                {"## " + chapters[page - 1] + "\n\n" + passages[page - 1]}
              </Markdown>
            </article>
            <small>{loc} · 选中正文可摘录</small>
          </Section>
          <details className="card" open={annotationsOpen} onToggle={e=>openAnnotations(e.currentTarget.open)}><summary>摘录与批注</summary>
            {sel && <small>摘录来源 · {selection.location}</small>}
            <textarea
              aria-label="选中内容"
              value={sel}
              onChange={(e) =>
                setSelection({
                  text: e.target.value,
                  location: sel ? selection.location : loc,
                })
              }
              placeholder="选中或输入摘录"
            />
            <input
              placeholder="批注（可选）"
              value={comment}
              onChange={(e) => C(e.target.value)}
            />
            <div className="bar">
              <button
                disabled={!sel}
                onClick={() => {
                  update((v) =>
                    v.annotations.push({
                      id,
                      text: sel,
                      comment,
                      location: selection.location,
                    }),
                  );
                  C("");
                }}
              >
                保存高亮与批注
              </button>
              <button disabled={!sel} onClick={ask}>
                询问 Agent
              </button>
              <button disabled={!sel} onClick={newNote}>
                新建笔记
              </button>
              <select value={target} onChange={(e) => T(e.target.value)}>
                <option value="">选择已有笔记</option>
                {s.notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
              <button
                disabled={!sel || !target}
                onClick={() => {
                  appendExcerpt(target, excerpt);
                  notify("已追加摘录");
                }}
              >
                确认追加
              </button>
            </div>
            {s.annotations
              .filter((a) => a.id === id)
              .map((a, i) => (
                <p key={i}>
                  <mark>{a.text}</mark> · {a.location}　{a.comment}
                </p>
              ))}
          </details>
        </>
      ) : (
        <>
          <Section title="内容摘要">
            {r.parse==="已完成" && r.ai==="已完成"?<><p className="study-summary">{r.summary}</p><small>模拟摘要 · 来源：{r.url?<a href={r.url} target="_blank" rel="noreferrer">{new URL(r.url).hostname} ↗</a>:r.title}</small></>:
            <><p>{r.parse==="解析失败"?"来源暂时无法解析。":r.parse==="部分解析"?"仅获得部分内容，完整摘要尚不可用。":"摘要尚未生成。"}</p><small>解析：{r.parse}　分析：{r.ai}</small>
            {["解析失败","部分解析"].includes(r.parse)&&<button onClick={()=>update(state=>{const item=state.resources.find(x=>x.id===id)!;item.parse="正在解析";item.ai="等待处理"})}>重新解析</button>}</>}
          </Section>
          {r.parse==="已完成" && r.ai==="已完成"&&<details className="card"><summary>知识点与深度分析</summary><p>{r.tags.join("、")} · {r.title}</p>
            <p>覆盖范围　{r.summary}</p>
            <p>适合人群　正在建立{r.tags[0] || "专题"}基础的学习者</p>
            <p>内容深度　{assessment.depth}</p>
            <p>前置知识　{assessment.prerequisite}</p>
            <p>实践任务　{assessment.exercise}</p>
            <p>
              学习建议 · 模拟推理　先理解术语，再通过一个可复现的例子检验结论。
            </p>
          </details>}
          <Section title="关联知识">
            {related.map((rel) => {
              const item = s.resources.find((x) => x.id === rel.target);
              return (
                item && (
                  <button
                    className="row"
                    key={item.id}
                    onClick={() => go("resource/" + item.id)}
                  >
                    <IconTile type={item.type} />
                    <span>
                      {item.title}
                      <small>
                        {rel.kind} · {rel.reason}
                      </small>
                    </span>
                  </button>
                )
              );
            })}
            {!related.length && <Empty />}
          </Section>
          <Section title="资料归类">
            <select
              aria-label="加入专题"
              value=""
              onChange={(e) => {
                const f = e.target.value;
                update(
                  (v) =>
                    (v.resources.find((x) => x.id === id)!.folders = [
                      ...new Set([...r.folders, f]),
                    ]),
                );
              }}
            >
              <option value="">加入专题</option>
              {s.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const t = prompt("新标签")?.trim();
                if (t)
                  update((v) => {
                    v.resources.find((x) => x.id === id)!.tags = [
                      ...new Set([...r.tags, t]),
                    ];
                    if (!v.tags.includes(t)) v.tags.push(t);
                  });
              }}
            >
              添加标签
            </button>
          </Section>
        </>
      )}
    </div>
  );
}
