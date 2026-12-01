import { useState } from "react";
import { GitBranch, FolderTree } from "lucide-react";
import { Picker } from "../components/Browse";
import { useWorkspace } from "../services/workspace";
import { exportPath, lineage, relativeDir } from "../services/exportPaths";
type Settings = ReturnType<typeof useWorkspace>["settings"];
export function GitHubSettings({
  rules,
  change,
}: {
  rules: Settings;
  change: (v: Settings) => void;
}) {
  const s = useWorkspace(),
    [search, find] = useState(""),
    [edit, setEdit] = useState<string | null>(null),
    [path, setPath] = useState(""),
    [pick, open] = useState(false);
  const folders = s.folders.map((f) => ({
    id: f.id,
    label: lineage(s.folders, f.id)
      .map((x) => x.title)
      .join(" / "),
  }));
  const mappings = Object.entries(rules.mapping || {}).filter(
    ([, path]) => path,
  );
  const examples = s.notes
    .filter((n) => n.folder)
    .filter((n, i, a) => a.findIndex((o) => o.folder === n.folder) === i)
    .slice(0, 3);
  const saveRule = () => {
    if (edit && relativeDir(path)) {
      change({ ...rules, mapping: { ...rules.mapping, [edit]: path.trim() } });
      setEdit(null);
    }
  };
  return (
    <div className="export-settings">
      <section>
        <h3>
          <GitBranch size={17} /> 仓库连接
        </h3>
        <div className="browse-bar">
          <label>
            Repository
            <input
              required
              pattern="[^ /]+/[^ /]+"
              value={rules.repo}
              onChange={(e) => change({ ...rules, repo: e.target.value })}
            />
          </label>
          <label>
            目标分支
            <input
              required
              value={rules.branch || ""}
              onChange={(e) => change({ ...rules, branch: e.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={() => change({ ...rules, connected: !rules.connected })}
          >
            {rules.connected ? "断开模拟连接" : "连接模拟仓库"}
          </button>
        </div>
        <small>
          {rules.connected ? "已连接 · 本地模拟" : "未连接 · 可预览路径"}
        </small>
      </section>
      <section>
        <h3>
          <FolderTree size={17} /> 默认导出规则
        </h3>
        <div className="browse-bar">
          <label>
            根目录
            <input
              required
              value={rules.dir}
              onChange={(e) => {
                e.target.setCustomValidity(
                  relativeDir(e.target.value) ? "" : "请输入仓库内的相对目录",
                );
                change({ ...rules, dir: e.target.value });
              }}
            />
          </label>
          <label>
            文件命名
            <select
              value={rules.naming || "title"}
              onChange={(e) => change({ ...rules, naming: e.target.value })}
            >
              <option value="title">使用标题</option>
              <option value="id">使用稳定 ID</option>
            </select>
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={rules.inherit !== false}
            onChange={(e) => change({ ...rules, inherit: e.target.checked })}
          />{" "}
          继承专题目录层级
        </label>
      </section>
      <section>
        <h3>新文件路径预览</h3>
        <small>已导出对象再次导出时沿用原路径。</small>
        {examples.map((n) => (
          <div className="path-row" key={n.id}>
            <b>{n.title}</b>
            <code>{exportPath(rules, n, s.folders)}</code>
          </div>
        ))}
      </section>
      <section>
        <header>
          <h3>特殊目录规则</h3>
          <button type="button" onClick={() => open(true)}>
            ＋ 新增规则
          </button>
        </header>
        {!!mappings.length && (
          <input
            aria-label="搜索规则"
            placeholder="搜索规则"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        )}
        {mappings
          .filter(([id, path]) =>
            ((folders.find((f) => f.id === id)?.label || "") + path).includes(
              search,
            ),
          )
          .map(([id, path]) => (
            <div className="path-row" key={id}>
              <b>{folders.find((f) => f.id === id)?.label || id}</b>
              <code>{path}</code>
              <small>
                覆盖{" "}
                {
                  s.folders.filter(
                    (f) =>
                      lineage(s.folders, f.id)
                        .filter((x) => rules.mapping?.[x.id])
                        .at(-1)?.id === id,
                  ).length
                }{" "}
                个专题（含本级），更具体的规则优先
              </small>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setEdit(id);
                    setPath(path);
                  }}
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const mapping = { ...rules.mapping };
                    delete mapping[id];
                    change({ ...rules, mapping });
                    setEdit(null);
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))}
        {!mappings.length && <small>全部专题沿用默认规则。</small>}
        {edit !== null && (
          <div className="bar">
            <label>
              {folders.find((f) => f.id === edit)?.label}
              <input
                placeholder="覆盖目录"
                value={path}
                onChange={(e) => setPath(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!relativeDir(path)}
              onClick={saveRule}
            >
              应用目录
            </button>
            <button type="button" onClick={() => setEdit(null)}>
              取消
            </button>
          </div>
        )}
        {pick && (
          <Picker
            title="选择例外专题"
            options={folders}
            chosen={[]}
            toggle={(id) => {
              setEdit(id);
              setPath(rules.mapping?.[id] || "");
              open(false);
            }}
            close={() => open(false)}
          />
        )}
      </section>
      <section>
        <h3>导出记录</h3>
        {s.exports.length ? (
          s.exports.map((entry, i) => (
            <div className="path-row" key={i}>
              {typeof entry === "string" ? (
                <>
                  <small>历史记录</small>
                  <code>{entry}</code>
                </>
              ) : (
                <>
                  <b>
                    {entry.title} · {entry.status}
                  </b>
                  <code>
                    {entry.repo} @ {entry.branch} / {entry.path}
                  </code>
                  <small>
                    {new Date(entry.date).toLocaleString()}　{entry.reason}
                  </small>
                </>
              )}
            </div>
          ))
        ) : (
          <small>暂无模拟导出</small>
        )}
      </section>
    </div>
  );
}
