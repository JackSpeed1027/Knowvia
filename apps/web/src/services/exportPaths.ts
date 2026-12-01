import type { Folder } from "./data";
export interface ExportRules {
  repo: string;
  dir: string;
  branch?: string;
  inherit?: boolean;
  naming?: string;
  mapping: Record<string, string>;
}
export interface ExportItem {
  id: string;
  title: string;
  folder: string;
}
export interface ExportRecord {
  id: string;
  title: string;
  repo: string;
  branch: string;
  path: string;
  date: string;
  status: "已导出" | "冲突" | "失败";
  reason: string;
}
export function lineage(folders: Folder[], id: string) {
  const chain: Folder[] = [];
  let folder = folders.find((f) => f.id === id);
  while (folder && !chain.some((f) => f.id === folder?.id)) {
    chain.unshift(folder);
    const parent = folder.parent;
    folder = folders.find((f) => f.id === parent);
  }
  return chain;
}
function segment(value: string) {
  return (
    value
      .replace(/[\\/:*?"<>|]/g, "-")
      .replace(/^\.+|[. ]+$/g, "")
      .trim() || "未命名"
  );
}
export function relativeDir(value: string) {
  return value
    .trim()
    .split("/")
    .every(
      (s) => s.trim() && s !== "." && s !== ".." && !/[\\:*?"<>|]/.test(s),
    );
}
export function exportPath(
  rules: ExportRules,
  item: ExportItem,
  folders: Folder[],
) {
  const chain = lineage(folders, item.folder);
  let prefix = rules.dir,
    start = 0;
  chain.forEach((folder, index) => {
    const override = rules.mapping?.[folder.id];
    if (override) {
      prefix = override;
      start = index + 1;
    }
  });
  const subfolders =
    rules.inherit === false
      ? []
      : chain.slice(start).map((f) => segment(f.title));
  return [
    prefix,
    ...subfolders,
    segment(rules.naming === "id" ? item.id : item.title) + ".md",
  ]
    .filter(Boolean)
    .join("/");
}
export function targetPath(
  rules: ExportRules,
  item: ExportItem,
  folders: Folder[],
  history: (ExportRecord | string)[],
) {
  const branch = rules.branch || "main";
  for (const entry of history) {
    if (typeof entry === "string") {
      if (
        branch === "main" &&
        entry.startsWith(rules.repo + "/") &&
        entry.endsWith("/" + item.id + ".md")
      )
        return entry.slice(rules.repo.length + 1);
    } else if (
      entry.status === "已导出" &&
      entry.id === item.id &&
      entry.repo === rules.repo &&
      entry.branch === branch
    )
      return entry.path;
  }
  const candidate = exportPath(rules, item, folders);
  const occupied = history.some(
    (e) =>
      typeof e !== "string" &&
      e.status === "已导出" &&
      e.repo === rules.repo &&
      e.branch === branch &&
      e.path === candidate &&
      e.id !== item.id,
  );
  return occupied ? candidate.slice(0, -3) + "-" + item.id + ".md" : candidate;
}
