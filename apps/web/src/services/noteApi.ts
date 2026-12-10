import { request, writeRequest } from "./authApi";

export type NoteFields = { title: string; markdown: string };
export type NoteSummary = { id: string; title: string; version: number; updatedAt: string };
export type SavedNote = NoteSummary & NoteFields & { folderId?: string | null };
export type NoteExcerpt = {
  id: string; resourceId: string; bodyVersion: string; paragraph: number; quote: string;
  sourceTitle: string; sourceUrl: string; currentSource: boolean;
};
export type NoteDetail = { note: SavedNote; excerpts: NoteExcerpt[] };
export type QuestionSource = { resourceId: string; turnId: string } | { folderId: string; turnId: string }
  | { resourceId: string; summaryVersion: string };
export type QuestionNoteDraft = NoteFields & {
  sourceTitle?: string; folderName?: string; historicalSource?: boolean;
  citations: { paragraph: number; quote: string; sourceTitle?: string; historicalSource?: boolean;
    sourceUrl?: string | null; timestamp?: string | null }[];
};
const questionPath = (source: QuestionSource) => {
  if ("summaryVersion" in source) {
    return `/resources/${source.resourceId}/video-summary/${encodeURIComponent(source.summaryVersion)}/note-draft`;
  }
  const parent = "folderId" in source ? `/folders/${source.folderId}` : `/resources/${source.resourceId}`;
  return `${parent}/questions/${source.turnId}/note-draft`;
};
type Capture = {
  id: string; noteId: string | null; newTitle: string;
  bodyVersion: string; paragraph: number; quote: string;
};

/** 正式笔记使用会话和 CSRF。所有路径均限定到当前服务端工作空间。 */
export function workspaceNoteApi(workspaceId: string) {
  const base = `/workspaces/${workspaceId}`;
  async function read<T>(path: string): Promise<T> {
    return (await request(base + path)).json();
  }
  async function write<T>(path: string, method: "POST" | "PATCH", body: object): Promise<T> {
    return (await writeRequest(base + path, method, body)).json();
  }
  return {
    list: (folderId?: string) => read<NoteSummary[]>(folderId ? `/folders/${folderId}/notes` : "/notes"),
    detail: (id: string) => read<NoteDetail>(`/notes/${id}`),
    create: (id: string, content: NoteFields) => write<SavedNote>("/notes", "POST", { id, ...content }),
    save: (id: string, content: NoteFields, version: number) => write<SavedNote>(`/notes/${id}`, "PATCH", { ...content, version }),
    versions: (id: string, before?: number) => read<{ version: number; savedAt: string }[]>(
      `/notes/${id}/versions${before ? `?before=${before}` : ""}`),
    version: (id: string, version: number) => read<NoteFields>(`/notes/${id}/versions/${version}`),
    capture: (id: string, input: Capture) => write<string>(`/resources/${id}/note-excerpts`, "POST", input),
    questionDraft: (source: QuestionSource) => read<QuestionNoteDraft>(questionPath(source)),
    saveQuestionDraft: (source: QuestionSource, id: string, content: NoteFields, folderId?: string | null) =>
      write<SavedNote>(questionPath(source), "POST", { id, ...content, folderId }),
  };
}

export type NoteApi = ReturnType<typeof workspaceNoteApi>;
