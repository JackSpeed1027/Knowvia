import assert from "node:assert/strict";
import { test } from "node:test";
import {
  exportPath,
  relativeDir,
  targetPath,
  type ExportRecord,
} from "../src/services/exportPaths.ts";

const folders = [
  { id: "ai", title: "AI", parent: "" },
  { id: "graph", title: "Graphs", parent: "ai" },
];
const item = { id: "n1", title: "A/B", folder: "graph" };
const rules = { repo: "demo/notes", dir: "notes", branch: "main", mapping: {} };
test("inheritance, nearest override and flat naming use the same resolver", () => {
  assert.equal(exportPath(rules, item, folders), "notes/AI/Graphs/A-B.md");
  assert.equal(
    exportPath({ ...rules, mapping: { ai: "lab" } }, item, folders),
    "lab/Graphs/A-B.md",
  );
  assert.equal(
    exportPath(
      { ...rules, mapping: { ai: "lab", graph: "special" } },
      item,
      folders,
    ),
    "special/A-B.md",
  );
  assert.equal(
    exportPath({ ...rules, inherit: false, naming: "id" }, item, folders),
    "notes/n1.md",
  );
  assert.equal(relativeDir("../notes"), false);
});
test("successful exports pin their target per branch and old history remains usable", () => {
  const record: ExportRecord = {
    ...item,
    repo: rules.repo,
    branch: "main",
    path: "previous/file.md",
    status: "已导出",
    reason: "",
    date: "2026-11-28",
  };
  assert.equal(targetPath(rules, item, folders, [record]), record.path);
  assert.equal(
    targetPath({ ...rules, branch: "next" }, item, folders, [record]),
    exportPath(rules, item, folders),
  );
  assert.equal(
    targetPath(rules, item, folders, ["demo/notes/legacy/n1.md"]),
    "legacy/n1.md",
  );
  assert.equal(
    targetPath(rules, item, folders, [{ ...record, status: "冲突" }]),
    exportPath(rules, item, folders),
  );
});
