import { useState } from "react";
import { Modal, notify } from "../components/shared";
import { useWorkspace, update } from "../services/workspace";
import {
  relativeDir,
  targetPath,
  type ExportItem,
} from "../services/exportPaths";
export function ExportDialog({
  item,
  body,
  close,
}: {
  item: ExportItem;
  body: string;
  close: () => void;
}) {
  const s = useWorkspace(),
    [conflict, setConflict] = useState(false),
    [failed, setFailed] = useState(false);
  const { repo, connected } = s.settings,
    branch = s.settings.branch || "main";
  const path = targetPath(s.settings, item, s.folders, s.exports);
  function confirm() {
    const status = conflict ? "冲突" : failed ? "失败" : "已导出";
    const reason = conflict
      ? "远端文件已修改，已暂停写入"
      : failed
        ? "模拟仓库暂时不可用"
        : "";
    update((v) =>
      v.exports.unshift({
        id: item.id,
        title: item.title,
        repo,
        branch,
        path,
        date: new Date().toISOString(),
        status,
        reason,
      }),
    );
    notify(reason || "已记录模拟导出");
    close();
  }
  return (
    <Modal title="模拟 GitHub 导出预览" close={close}>
      <small>
        {repo} · {branch}
      </small>
      <code className="target-path">{path}</code>
      <pre>{body}</pre>
      <label>
        <input
          type="checkbox"
          checked={conflict}
          onChange={(e) => setConflict(e.target.checked)}
        />{" "}
        模拟远端文件已修改
      </label>
      <details>
        <summary>模拟仓库响应</summary>
        <label>
          <input
            type="checkbox"
            checked={failed}
            onChange={(e) => setFailed(e.target.checked)}
          />{" "}
          仓库暂时不可用
        </label>
      </details>
      {conflict && (
        <p role="status">检测到外部修改。此次导出将暂停，远端版本保留。</p>
      )}
      <button
        className="primary"
        disabled={!connected || !relativeDir(path)}
        onClick={confirm}
      >
        {!connected
          ? "请先在设置中连接模拟仓库"
          : conflict
            ? "保留远端文件并记录冲突"
            : "确认模拟导出"}
      </button>
    </Modal>
  );
}
