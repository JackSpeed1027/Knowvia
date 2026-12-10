import { AuthRequestError, request, writeRequest } from "./authApi";
import { workspaceNoteApi } from "./noteApi";
import { discussionApi } from "./discussionApi";

export type LibraryApi = ReturnType<typeof libraryApi>;

export function workspaceError(failure: unknown) {
  if (failure instanceof AuthRequestError) {
    if (failure.status === 400) return "请检查名称、链接或分类选项。";
    if (failure.status === 401) return "登录会话已失效，请重新登录。";
    if (failure.status === 404) return "找不到该资料或分类，请刷新后重试。";
    if (failure.status === 409) return "名称已存在或资料已更新，请检查后重试。";
  }
  return "暂时无法完成操作，请重试。";
}

export type Folder = { id: string; parentId: string | null; name: string };
export type Tag = { id: string; name: string };
export type Resource = {
  id: string;
  url: string;
  title: string;
  organizationStatus: string;
  version: number;
};
export type Saved = { resource: Resource; reused: boolean };
export type Classified = { resource: Resource; folderIds: string[]; tagIds: string[] };
export type Result<T> = { operation: string; status: number; body: T };
export type SearchKind = "resource" | "note";
export type SearchFilter = "all" | SearchKind;
export type SearchResults = {
  items: { id: string; kind: SearchKind; title: string; leading: string; match: string; trailing: string }[];
  hasMore: boolean;
};
export type ResourcePage = {
  items: Resource[];
  nextCursor: string | null;
  inboxCount: number;
  contentStatuses: Record<string, string>;
  contentTitles: Record<string, string>;
};
export type WebContent = {
  status: string;
  title: string | null;
  body: string | null;
  sourceUrl: string | null;
  errorCode: string | null;
  retryable: boolean;
  sourceDescription: string | null;
  retryAt: string | null;
  kind: "article" | "product" | "web" | "video" | null;
  videoPhase?: "video_source" | "video_audio" | "video_transcribing" | "video_subtitle" | "video_asr"
    | "video_cloud_upload" | "video_cloud_queued" | "video_cloud_running" | "video_cloud_asr" | null;
  videoCompletedSeconds?: number | null;
  videoTotalSeconds?: number | null;
  videoDurationSeconds?: number | null;
  videoCloudEnabled?: boolean;
  videoMode?: "local" | "cloud" | null;
  videoCloudUsageMs?: number | null;
  videoAllowance?: {
    availableSeconds: number; reservedSeconds: number; usedSeconds: number;
    resourceReservedSeconds: number; resourceUsedSeconds: number;
  } | null;
  updatedAt?: string | null;
  author: string | null;
  publishedOn: string | null;
  bodyVersion: string | null;
  headings: { offset: number; level: number }[];
};
export type ReadingItem = { text: string; paragraph: number };
export type VideoVisualReport = {
  status: "not_started" | "queued" | "running" | "ready" | "failed";
  visionModel: string | null;
  errorCode: string | null;
  updatedAt: string | null;
  frames: { index: number; paragraph: number; millis: number; timestamp: string; sourceUrl: string;
    topic: string; quote: string; description: string | null }[];
};
export type QuestionSelection = { paragraph: number; text: string };
export type QuestionTurn = {
  id: string; bodyVersion: string; question: string; selection: QuestionSelection | null;
  provider: string; model: string; status: "queued" | "running" | "ready" | "failed";
  answer: { text: string; citations: { paragraph: number; quote: string; sourceUrl?: string | null;
    timestamp?: string | null }[]; partial: boolean } | null;
  errorCode: string | null; createdAt: string; updatedAt: string; retryAt: string | null; retryable: boolean;
};
export type QuestionHistory = { turns: QuestionTurn[]; nextCursor: string | null; configured: boolean };
type TopicSource = { resourceId: string; title: string; bodyVersion: string };
export type TopicTurn = {
  id: string; question: string; sources: TopicSource[]; provider: string; model: string;
  status: QuestionTurn["status"]; errorCode: string | null; retryAt: string | null; retryable: boolean;
  answer: { text: string; citations: { source: TopicSource; paragraph: number; quote: string }[];
    partial: boolean; insufficient: boolean } | null;
};
export type TopicHistory = { turns: TopicTurn[]; nextCursor: string | null };
export type TopicOptions = { items: { id: string; title: string }[]; configured: boolean; hasMore: boolean };
export type ReadingAssistance = {
  status: "not_started" | "queued" | "running" | "ready" | "failed" | "stale";
  configured: boolean;
  canGenerate: boolean;
  result: { summary: string; points: ReadingItem[]; navigation: ReadingItem[]; partial: boolean } | null;
  model: string | null;
  errorCode: string | null;
  currentBodyVersion: string | null;
  progress: {
    phase: "preparing" | "waiting_model" | "validating" | null;
    provider: string | null; requestedModel: string | null;
    startedAt: string | null; updatedAt: string;
    httpStatus: number | null; retryAt: string | null;
  } | null;
};
type OrganizationResult = { item: Classified; changedCount: number; inboxCount: number };
type BatchOrganizationResult = { selectedCount: number; changedCount: number; inboxCount: number };

export function libraryApi(workspaceId: string) {
  // 使用服务端返回的空间 ID，并让页面显示实际调用的路径。
  const base = `/workspaces/${workspaceId}`;

  async function run<T>(suffix: string, method: "GET" | "POST" | "PATCH", body?: object): Promise<Result<T>> {
    const path = base + suffix;
    const response = method === "GET" ? await request(path) : await writeRequest(path, method, body);
    return { operation: `${method} /api/v1${path}`, status: response.status, body: await response.json() };
  }

  return {
    workspaceId,
    notes: workspaceNoteApi(workspaceId),
    discussion: discussionApi(workspaceId),
    search: async (q: string, type: SearchFilter, signal: AbortSignal): Promise<SearchResults> => {
      const params = new URLSearchParams({ q, type });
      return (await request(`${base}/search?${params}`, { signal })).json();
    },
    questions: (resourceId: string, before?: string) =>
      run<QuestionHistory>(`/resources/${resourceId}/questions${before ? "?" + new URLSearchParams({ before }) : ""}`, "GET"),
    question: (resourceId: string, id: string) => run<QuestionTurn>(`/resources/${resourceId}/questions/${id}`, "GET"),
    // 专题只发送用户选定的资料 ID。正文和专题归属由服务端检验。
    topicSources: (folder: string) => run<TopicOptions>(`/folders/${folder}/questions/sources`, "GET"),
    topicQuestions: (folder: string, before?: string) => run<TopicHistory>(
      `/folders/${folder}/questions${before ? "?" + new URLSearchParams({ before }) : ""}`, "GET"),
    topicQuestion: (folder: string, id: string) => run<TopicTurn>(`/folders/${folder}/questions/${id}`, "GET"),
    askTopic: (folder: string, id: string, question: string, resourceIds: string[]) =>
      run<TopicTurn>(`/folders/${folder}/questions`, "POST", { id, question, resourceIds }),
    retryTopic: (folder: string, id: string) => run<TopicTurn>(`/folders/${folder}/questions/${id}/retry`, "POST"),
    askQuestion: (resourceId: string, id: string, bodyVersion: string, question: string, selection: QuestionSelection | null) =>
      run<QuestionTurn>(`/resources/${resourceId}/questions`, "POST", { id, bodyVersion, question, selection }),
    retryQuestion: (resourceId: string, id: string) =>
      run<QuestionTurn>(`/resources/${resourceId}/questions/${id}/retry`, "POST"),
    folders: () => run<Folder[]>("/folders", "GET"),
    tags: () => run<Tag[]>("/tags", "GET"),
    resources: (view: "inbox" | "resources", cursor?: string, folderId?: string, tagId?: string) => {
      const params = new URLSearchParams();
      if (cursor) params.set("cursor", cursor);
      if (folderId) params.set("folderId", folderId);
      if (tagId) params.set("tagId", tagId);
      return run<ResourcePage>(`/${view}?${params}`, "GET");
    },
    detail: (resourceId: string) => run<Classified>(`/resources/${resourceId}`, "GET"),
    content: (resourceId: string) => run<WebContent>(`/resources/${resourceId}/content`, "GET"),
    retryContent: (resourceId: string) => run<WebContent>(`/resources/${resourceId}/content/retry`, "POST"),
    // 只提交转写方式。分 P 时长、供应商和测试额度由后台确认。
    transcribeVideo: (resourceId: string, mode: "local" | "cloud") =>
      run<WebContent>(`/resources/${resourceId}/content/video-transcription`, "POST", { mode }),
    readingAssistance: (resourceId: string) =>
      run<ReadingAssistance>(`/resources/${resourceId}/reading-assistance`, "GET"),
    generateReadingAssistance: (resourceId: string, bodyVersion: string) =>
      run<ReadingAssistance>(`/resources/${resourceId}/reading-assistance`, "POST", { bodyVersion }),
    // 图像 URL 同源且分别鉴权，轮询只读取文字和时间。
    visualReport: (resource: string, version: string) =>
      run<VideoVisualReport>(`/resources/${resource}/visual-report/${version}`, "GET"),
    generateVisualReport: (resource: string, version: string, analyze: boolean) =>
      run<VideoVisualReport>(`/resources/${resource}/visual-report/${version}`, "POST", { analyze }),
    visualReportImage: (resource: string, version: string, index: number) =>
      `/api/v1${base}/resources/${resource}/visual-report/${version}/frames/${index}`,
    complete: (resourceId: string, destinationFolderId: string | null) =>
      run<OrganizationResult>(`/resources/${resourceId}/complete-organization`, "POST", { destinationFolderId }),
    completeBatch: (resourceIds: string[], destinationFolderId: string | null) =>
      run<BatchOrganizationResult>("/resources/batch-complete-organization", "POST", { resourceIds, destinationFolderId }),
    returnToInbox: (resourceId: string) =>
      run<OrganizationResult>(`/resources/${resourceId}/return-to-inbox`, "POST"),
    addFolder: (name: string, parentId: string | null) =>
      run<Folder>("/folders", "POST", { name, parentId }),
    addTag: (name: string) => run<Tag>("/tags", "POST", { name }),
    save: (url: string, title: string) => run<Saved>("/resources", "POST", { url, title }),
    classify: (resource: Resource, field: "folderIds" | "tagIds", ids: string[]) =>
      run<Classified>(`/resources/${resource.id}/classification`, "PATCH", { version: resource.version, [field]: ids }),
    saveClassification: (resource: Resource, folderIds: string[], tagIds: string[]) =>
      run<Classified>(`/resources/${resource.id}/classification`, "PATCH", { version: resource.version, folderIds, tagIds }),
  };
}
