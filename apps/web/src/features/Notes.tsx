import { ExportDialog } from "./ExportDialog";
import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import { go, Empty, Section, notify } from "../components/shared";
import {
  useWorkspace,
  uid,
  saveNote,
  noteFields,
  matchesNote,
  type NoteFields,
} from "../services/workspace";
export function Editor({ id }: { id: string }) {
  const s = useWorkspace(),
    n = s.notes.find((n) => n.id === id),
    draftKey = "knowvia.draft." + id;
  type Draft = { base: NoteFields | null; value: NoteFields };
  const [exporting, setExporting] = useState(false);
  const formal = n ? noteFields(n) : null;
  const [local, setLocal] = useState<Draft | null>(() => {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return null;
    const stored = JSON.parse(raw);
    if ("value" in stored) return stored as Draft;
    // Older drafts have no baseline. Preserve differing content for review.
    const value = noteFields(stored);
    return matchesNote(value, formal) ? null : { base: null, value };
  });
  const draft = local?.value ??
    formal ?? {
      title: "未命名笔记",
      body: "",
      source: "",
      folder: "",
      tags: [],
    };
  const conflict = !!local && !matchesNote(local.base, formal);
  const [preview, P] = useState(false),
    [req, R] = useState(""),
    [proposal, A] = useState(""),
    [version, V] = useState<string | null>(null);
  useEffect(() => {
    if (!local) sessionStorage.removeItem(draftKey);
  }, [draftKey, local]);
  function clearDraft() {
    sessionStorage.removeItem(draftKey);
    setLocal(null);
    A("");
  }
  function editDraft(value: NoteFields) {
    if (matchesNote(value, formal)) {
      clearDraft();
      return;
    }
    const next = { base: local ? local.base : formal, value };
    sessionStorage.setItem(draftKey, JSON.stringify(next));
    setLocal(next);
  }
  function save(copy = false) {
    const real = copy || !n ? uid() : n.id;
    const title = copy ? draft.title + " · 草稿副本" : draft.title;
    const expected = copy || !n ? null : local ? local.base : formal;
    if (!saveNote({ ...draft, title, id: real }, expected)) {
      notify("正式笔记已更新，请核对草稿");
      return;
    }
    clearDraft();
    go("note/" + real);
    notify("已保存为正式笔记");
  }
  return (
    <>
      <header>
        <h1>{n ? "编辑笔记" : "笔记草稿"}</h1>
        {n && <button onClick={() => setExporting(true)}>导出正式版本</button>}
        <button
          className="primary"
          disabled={!draft.title.trim() || conflict || (!!n && !local)}
          onClick={() => save()}
        >
          保存正式笔记
        </button>
      </header>
      {exporting && n && (
        <ExportDialog
          item={n}
          body={n.body}
          close={() => setExporting(false)}
        />
      )}
      {conflict && n && (
        <Section title="正式笔记和草稿内容不同">
          <p role="status">
            下方编辑区保留了未保存草稿。可以另存副本，保留两份内容。
          </p>
          <h3>最新正式笔记 · {n.title}</h3>
          <pre>{n.body}</pre>
          <button disabled={!draft.title.trim()} onClick={() => save(true)}>
            将草稿另存为副本
          </button>
          <button
            onClick={() => {
              if (confirm("放弃这份草稿，使用最新正式笔记？")) clearDraft();
            }}
          >
            放弃草稿并使用正式笔记
          </button>
        </Section>
      )}
      <section className="card">
        <input
          className="big"
          aria-label="笔记标题"
          value={draft.title}
          onChange={(e) => editDraft({ ...draft, title: e.target.value })}
        />
        <div className="bar">
          <select
            aria-label="专题"
            value={draft.folder}
            onChange={(e) => editDraft({ ...draft, folder: e.target.value })}
          >
            <option value="">无专题</option>
            {s.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          <input
            placeholder="标签，以逗号分隔"
            value={draft.tags.join(",")}
            onChange={(e) =>
              editDraft({ ...draft, tags: e.target.value.split(",") })
            }
          />
          <select
            aria-label="来源资料"
            value={draft.source}
            onChange={(e) => editDraft({ ...draft, source: e.target.value })}
          >
            <option value="">无关联来源</option>
            {s.resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </div>
        <button onClick={() => P(!preview)}>
          {preview ? "编辑 Markdown" : "预览 Markdown"}
        </button>
        {preview ? (
          <Markdown>{draft.body}</Markdown>
        ) : (
          <textarea
            className="editor"
            aria-label="Markdown 正文"
            value={draft.body}
            onChange={(e) => {
              editDraft({ ...draft, body: e.target.value });
              A("");
            }}
          />
        )}
        <small>
          {local
            ? "未保存草稿 · 已暂存于本标签页"
            : n
              ? "当前为最新正式笔记"
              : "新笔记草稿"}
        </small>
      </section>
      <Section title="AI 修改建议">
        <div className="bar">
          <input
            placeholder="输入修改要求"
            value={req}
            onChange={(e) => R(e.target.value)}
          />
          <button
            disabled={!req.trim()}
            onClick={() =>
              A(
                draft.body +
                  "\n\n## 复习提示\n围绕「" +
                  req +
                  "」，列出一个例子并回到来源验证。",
              )
            }
          >
            生成模拟建议
          </button>
        </div>
        {proposal && (
          <>
            <small>修改前</small>
            <pre>{draft.body}</pre>
            <small>建议修改后</small>
            <pre>{proposal}</pre>
            <button
              onClick={() => {
                editDraft({ ...draft, body: proposal });
                A("");
              }}
            >
              接受到草稿
            </button>
            <button onClick={() => A("")}>拒绝</button>
          </>
        )}
      </Section>
      <Section title="版本历史">
        {n?.versions.map((v, i) => (
          <button key={i} onClick={() => V(v)}>
            历史版本 {n.versions.length - i}
          </button>
        ))}
        {!n?.versions.length && <Empty />}
        {version !== null && (
          <>
            <pre>当前：{draft.body}</pre>
            <pre>历史：{version}</pre>
            <button
              onClick={() => {
                if (n && confirm("将此历史正文恢复为新版本？")) {
                  saveNote(
                    { ...noteFields(n), id: n.id, body: version },
                    formal,
                  );
                  A("");
                  V(null);
                }
              }}
            >
              确认恢复
            </button>
          </>
        )}
      </Section>
    </>
  );
}
export function draftFrom(
  title: string,
  body: string,
  source: string,
  folder: string,
) {
  const id = uid();
  sessionStorage.setItem(
    "knowvia.draft." + id,
    JSON.stringify({ title, body, source, folder, tags: [] }),
  );
  go("note/" + id);
}
