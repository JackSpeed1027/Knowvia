import { useState } from "react";
import { UploadCloud } from "lucide-react";
import { Modal, go } from "../components/shared";
import { useWorkspace, importItems, linkItem } from "../services/workspace";
export function Import({ close }: { close: () => void }) {
  const s = useWorkspace(),
    [mode, M] = useState("单个链接"),
    [value, V] = useState(""),
    [files, F] = useState<File[]>([]),
    [folder, D] = useState(s.folders[0]?.id || ""),
    [msg, E] = useState(""),
    [done, S] = useState(false),
    [busy, B] = useState(false);
  async function submit() {
    B(true);
    try {
      const items = [];
      if (mode === "批量文件") {
        if (!files.length) throw Error("请选择文件");
        for (const f of files) {
          const hash = await crypto.subtle.digest(
            "SHA-256",
            await f.arrayBuffer(),
          );
          items.push({
            key: Array.from(new Uint8Array(hash)).join("-"),
            title: f.name,
            type:
              {
                pdf: "PDF",
                doc: "Word",
                docx: "Word",
                md: "Markdown",
                txt: "TXT",
              }[f.name.split(".").pop()?.toLowerCase() || ""] || "文档",
            url: "",
          });
        }
      } else {
        const lines = value.trim().split(/\r?\n/).filter(Boolean);
        if (!lines.length || (mode === "单个链接" && lines.length !== 1))
          throw Error("请检查链接数量");
        items.push(...lines.map(linkItem));
      }
      importItems(items, folder);
      E("模拟提交完成，共处理 " + items.length + " 项。重复资料已复用。");
      S(true);
    } catch (e) {
      E(e instanceof Error ? e.message : "导入失败");
    } finally {
      B(false);
    }
  }
  return (
    <Modal title="导入资料" close={close}>
      {!done && (
        <>
          <div className="tabs">
            {["单个链接", "批量链接", "批量文件"].map((x) => (
              <button
                className={x === mode ? "active" : ""}
                onClick={() => {
                  M(x);
                  E("");
                }}
                key={x}
              >
                {x}
              </button>
            ))}
          </div>
          {mode === "批量文件" ? (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                F(Array.from(e.dataTransfer.files));
              }}
            >
              <UploadCloud />
              拖放文件或选择文件
              <input
                type="file"
                multiple
                onChange={(e) => F(Array.from(e.target.files || []))}
              />
              {files.map((f) => f.name).join("、")}
            </label>
          ) : (
            <textarea
              aria-label="链接"
              value={value}
              placeholder={mode === "单个链接" ? "https://…" : "每行一个链接"}
              onChange={(e) => V(e.target.value)}
            />
          )}
          <label>
            目标专题
            <select value={folder} onChange={(e) => D(e.target.value)}>
              {s.folders.map((f) => (
                <option value={f.id} key={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </label>
          <p>本地模拟处理，仅保存文件元数据或链接。</p>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
      <button
        className="primary"
        disabled={busy}
        onClick={
          done
            ? () => {
                close();
                go("inbox");
              }
            : submit
        }
      >
        {done ? "查看收件箱" : busy ? "正在提交…" : "提交导入"}
      </button>
    </Modal>
  );
}
