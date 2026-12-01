import assert from "node:assert/strict";
import { test } from "node:test";
const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (k: string) => storage.get(k),
    setItem: (k: string, v: string) => storage.set(k, v),
  },
});
const { importItems, saveNote, tick, appendExcerpt, update } =
  await import("../src/services/workspace.ts");
const state = () => JSON.parse(storage.get("knowvia.prototype.v1")!);
test("explicit completion and reopening preserve identity across classification and processing", async () => {
  const { completeOrganization, returnToInbox, isInInbox } = await import("../src/services/workspace.ts");
  const resource = () => state().resources.find((r: { id: string }) => r.id === "r0");
  update((s) => {
    const r = s.resources.find((item) => item.id === "r0")!;
    delete r.organization_status;
    r.tags.push("review");
    r.folders = ["lang"];
    r.parse = "解析失败";
    r.ai = "分析失败";
  });
  const total = state().resources.length;
  assert.ok(isInInbox(resource()));
  assert.equal(completeOrganization(["r0", "r0"], "rag"), 1);
  assert.equal(completeOrganization(["r0"]), 0);
  assert.deepEqual(resource().folders, ["rag"]);
  assert.equal(state().resources.filter(isInInbox).length, total - 1);
  update((s) => { s.resources.find((r) => r.id === "r0")!.ai = "正在分析"; });
  tick();
  assert.equal(resource().ai, "已完成");
  assert.equal(isInInbox(resource()), false);
  returnToInbox("r0");
  assert.equal(state().resources.length, total);
  assert.ok(isInInbox(resource()));
  assert.ok(resource().tags.includes("review"));
});
test("repeated import reuses one resource across topics and preserves parse progression", () => {
  const item = {
    key: "https://example.com/",
    url: "https://example.com/",
    title: "Test",
    type: "网页",
  };
  importItems([item], "lang");
  importItems([item], "rag");
  assert.equal(state().resources.length, 13);
  assert.deepEqual(state().resources[0].folders, ["lang", "rag"]);
  tick();
  assert.equal(state().resources[0].parse, "正在解析");
  tick();
  assert.equal(state().resources[0].ai, "正在分析");
  tick();
  assert.equal(state().resources[0].ai, "已完成");
});
test("explicit save snapshots previous body and repeated saves preserve history", () => {
  const note = {
    id: "test",
    title: "Note",
    body: "first",
    folder: "lang",
    source: "r0",
    tags: [],
  };
  saveNote(note);
  saveNote({ ...state().notes[0], body: "second" });
  saveNote({ ...state().notes[0], body: "second" });
  assert.deepEqual(state().notes[0].versions, ["first"]);
});
test("completed research does not create a formal note", () => {
  const count = state().notes.length;
  for (let i = 0; i < 6; i++) tick();
  assert.equal(state().tasks[0].status, "已完成");
  assert.equal(state().notes.length, count);
  assert.equal(state().tasks[3].status, "已失败");
});


test("notification edits preserve a newer stored note", () => {
  const stored = state();
  const added = { ...stored.notes[0], id: "newer-note", title: "Newer" };
  stored.notes.push(added);
  storage.set("knowvia.prototype.v1", JSON.stringify(stored));
  update(s => { s.alerts[0].read = true; });
  assert.deepEqual(state().notes, stored.notes);
  assert.equal(state().alerts[0].read, true);
});

test("appending an excerpt preserves the note against a stale editor save", () => {
  const original = state().notes[0];
  appendExcerpt(original.id, "> 摘录 · 03:20");
  assert.equal(saveNote({ ...original, body: "尚未保存" }, original), false);
  const current = state().notes.find((n: {id: string}) => n.id === original.id);
  assert.equal(current.body, original.body + "\n\n> 摘录 · 03:20");
  assert.equal(current.versions[0], original.body);
  assert.equal(saveNote({ ...original, id: "draft-copy", body: "尚未保存" }, null), true);
  assert.equal(state().notes.find((n: {id: string}) => n.id === original.id).body, current.body);
});
