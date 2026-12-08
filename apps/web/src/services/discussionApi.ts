import { AuthRequestError, request, writeRequest } from "./authApi";

export type DiscussionSnapshot = {
  id: string; source: string; coverage: "unknown" | "partial" | "complete";
  commentCount: number; importedAt: string;
};

export type DiscussionComment = {
  position: number; id: string; parentId: string | null; text: string;
  author: string | null; url: string | null;
};

export const MAX_DISCUSSION_FILE_SIZE = 2 * 1024 * 1024;
export type DiscussionPreparation = {
  rulesVersion: string; total: number; replies: number; eligible: number; eligibleReplies: number;
  exclusions: { commentId: string; reason: string }[];
  estimate: { textCharacters: number; lowerTokens: number; upperTokens: number };
};
export type DiscussionCapability = { available: boolean; source: "github_issue" | "bilibili_unavailable" | "unsupported" };

/** 沿用工作空间会话和 CSRF，评论正文只发送到本站快照接口。 */
export function discussionApi(workspaceId: string) {
  const path = (resource: string) => `/workspaces/${workspaceId}/resources/${resource}/discussion-snapshots`;
  async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
    return (await request(url, { signal })).json();
  }
  return {
    capability: (resource: string, signal?: AbortSignal) =>
      read<DiscussionCapability>(`${path(resource)}/capability`, signal),
    async fetchSnapshot(resource: string): Promise<{
      snapshot: DiscussionSnapshot | null; reused: boolean; more: boolean; skipped: number;
    }> {
      return (await writeRequest(`${path(resource)}/fetch`, "POST")).json();
    },
    snapshots: (resource: string, before?: string, signal?: AbortSignal) =>
      read<{ items: DiscussionSnapshot[]; nextCursor: string | null }>(
        `${path(resource)}${before ? "?" + new URLSearchParams({ before }) : ""}`, signal),
    comments: (resource: string, snapshot: string, after: number, signal?: AbortSignal) =>
      read<{ items: DiscussionComment[]; nextCursor: number | null }>(
        `${path(resource)}/${snapshot}/comments?${new URLSearchParams({ after: String(after) })}`, signal),
    preparation: (resource: string, snapshot: string, signal?: AbortSignal) =>
      read<{ report: DiscussionPreparation | null }>(`${path(resource)}/${snapshot}/preparation`, signal),
    async prepare(resource: string, snapshot: string): Promise<{ report: DiscussionPreparation }> {
      return (await writeRequest(`${path(resource)}/${snapshot}/preparation`, "POST")).json();
    },
    async importSnapshot(resource: string, file: File): Promise<{ snapshot: DiscussionSnapshot; reused: boolean }> {
      if (file.size > MAX_DISCUSSION_FILE_SIZE) throw new AuthRequestError(413);
      const data: unknown = JSON.parse(await file.text());
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new SyntaxError("快照应为 JSON 对象");
      return (await writeRequest(path(resource), "POST", data)).json();
    },
  };
}

export type DiscussionApi = ReturnType<typeof discussionApi>;
