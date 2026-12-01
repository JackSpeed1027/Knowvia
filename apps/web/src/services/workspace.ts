import type { ExportRecord } from "./exportPaths.ts";
import { useSyncExternalStore } from "react";
import {
  resources,
  folders,
  tags,
  notes,
  chats,
  tasks,
  type Resource,
  type Note,
} from "./data.ts";
const initial = {
  resources,
  folders,
  tags,
  notes,
  chats,
  tasks,
  settings: {
    name: "林同学",
    email: "demo@knowvia.local",
    mode: "自动",
    repo: "personal/knowledge",
    dir: "notes",
    provider: "演示 Provider",
    primary: "快速模型",
    backup: "备用模型",
    connected: false,
    branch: "main",
    inherit: true,
    naming: "title",
    credential: "内置演示凭据",
    mapping: {} as Record<string, string>,
  },
  annotations: [] as {
    id: string;
    text: string;
    comment: string;
    location: string;
  }[],
  exports: [] as (string | ExportRecord)[],
  alerts: [
    "资料解析完成",
    "资料解析失败",
    "Agent 任务完成",
    "Agent 任务失败",
    "GitHub 导出成功",
    "GitHub 导出冲突",
  ].map((title, i) => ({
    title,
    target: [
      "resource/r0",
      "resource/r4",
      "task/t1",
      "task/t3",
      "settings",
      "settings",
    ][i],
    read: false,
  })),
};
const key = "knowvia.prototype.v1";
function restore(): typeof initial {
  try {
    return (
      JSON.parse(localStorage.getItem(key) || "null") ??
      structuredClone(initial)
    );
  } catch {
    return structuredClone(initial);
  }
}
let state = restore();
const listeners = new Set<() => void>();
export const uid = () => crypto.randomUUID();
export const today = () => new Date().toISOString().slice(0, 10);
export function update(fn: (s: typeof initial) => void) {
  const stored = localStorage.getItem(key);
  const next: typeof initial = stored
    ? JSON.parse(stored)
    : structuredClone(state);
  fn(next);
  localStorage.setItem(key, JSON.stringify(next));
  state = next;
  listeners.forEach((l) => l());
}
export const useWorkspace = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => state,
  );
export type NoteFields = Pick<
  Note,
  "title" | "body" | "source" | "folder" | "tags"
>;
export function noteFields({
  title,
  body,
  source,
  folder,
  tags,
}: NoteFields): NoteFields {
  return { title, body, source, folder, tags };
}
export function matchesNote(a: NoteFields | null, b: NoteFields | null) {
  return (
    JSON.stringify(a && noteFields(a)) === JSON.stringify(b && noteFields(b))
  );
}
function replaceBody(note: Note, body: string) {
  if (note.body !== body) note.versions.unshift(note.body);
  note.body = body;
  note.date = today();
}
export function appendExcerpt(noteId: string, excerpt: string) {
  update((s) => {
    const note = s.notes.find((n) => n.id === noteId);
    if (!note) throw new Error("目标笔记不存在");
    replaceBody(note, note.body + "\n\n" + excerpt);
  });
}
export function saveNote(
  input: NoteFields & { id: string },
  expected?: NoteFields | null,
) {
  let saved = false;
  update((s) => {
    const old = s.notes.find((n) => n.id === input.id);
    if (expected !== undefined && !matchesNote(old ?? null, expected)) return;
    if (old) {
      replaceBody(old, input.body);
      Object.assign(old, noteFields(input));
    } else s.notes.unshift({ ...input, date: today(), versions: [] });
    saved = true;
  });
  return saved;
}
export function linkItem(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error("请输入完整的 HTTP(S) 链接"); }
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("请输入 HTTP(S) 链接");
  url.hash = "";
  return { key: url.href, url: url.href, title: url.hostname + url.pathname,
    type: /(^|\.)bilibili\.com$/.test(url.hostname) ? "视频" : "网页" };
}
export function isInInbox(resource: Resource) {
  return resource.organization_status !== "organized";
}

export function completeOrganization(ids: string[], destination?: string) {
  const selected = new Set(ids);
  let count = 0;
  update((s) => {
    if (destination && !s.folders.some((f) => f.id === destination))
      throw new Error("目标专题不存在");
    for (const resource of s.resources) {
      if (!selected.has(resource.id) || !isInInbox(resource)) continue;
      if (destination) resource.folders = [destination];
      resource.organization_status = "organized";
      count++;
    }
  });
  return count;
}

export function returnToInbox(id: string) {
  update((s) => {
    const resource = s.resources.find((r) => r.id === id);
    if (resource) resource.organization_status = "pending";
  });
}

export function importItems(
  items: { key: string; title: string; type: string; url: string }[],
  folder: string,
) {
  const results: {id:string; reused:boolean}[] = [];
  update((s) => {
    for (const item of items) {
      const prior = s.resources.find(
        (r) => r.key === item.key || (item.url && r.url === item.url),
      );
      if (prior) {
        results.push({id:prior.id,reused:true});
        if (folder && !prior.folders.includes(folder)) prior.folders.push(folder);
        continue;
      }
      const r: Resource = {
        ...item,
        id: uid(),
        organization_status: "pending",
        author: "",
        folders: folder ? [folder] : [],
        tags: [],
        date: today(),
        parse: "等待处理",
        ai: "等待处理",
        summary: "此条目用于演示导入、解析与整理流程。",
        fav: false,
      };
      s.resources.unshift(r);
      results.push({id:r.id,reused:false});
    }
  });
  return results;
}
export function tick() {
  if (
    !state.tasks.some((t) => t.status === "正在执行") &&
    !state.resources.some(
      (r) => ["等待处理", "正在解析"].includes(r.parse) || r.ai === "正在分析",
    )
  )
    return;
  update((s) => {
    s.resources.forEach((r) => {
      if (r.parse === "等待处理") r.parse = "正在解析";
      else if (r.parse === "正在解析") {
        r.parse = "已完成";
        r.ai = "正在分析";
      } else if (r.ai === "正在分析") {
        r.ai = "已完成";
        s.alerts.unshift({
          title: r.title + " · 分析完成",
          target: "resource/" + r.id,
          read: false,
        });
      }
    });
    s.tasks.forEach((t) => {
      if (t.status === "正在执行" && ++t.step >= 5) {
        t.status = "已完成";
        s.alerts.unshift({
          title: t.title + " · 已完成",
          target: "task/" + t.id,
          read: false,
        });
      }
    });
  });
}
