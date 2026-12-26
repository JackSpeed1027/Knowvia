export type AppView =
  | 'home'
  | 'chat'
  | 'inbox'
  | 'sources'
  | 'topics'
  | 'topic'
  | 'reader'
  | 'notes'
  | 'tasks'
  | 'task_detail'
  | 'search'
  | 'settings';

export type SettingsTab =
  | 'account'
  | 'models'
  | 'memory'
  | 'export'
  | 'prompts'
  | 'data';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  bio: string;
  workspaceName: string;
  joinedAt: string;
}

export interface TopicFolder {
  id: string;
  name: string;
  parentId: string | null;
  description: string;
  accent: string;
  icon: string;
  pinned?: boolean;
  createdAt: string;
}

export type SourceType = 'web' | 'pdf' | 'video' | 'doc';
export type ParseStatus = 'parsing' | 'parsed' | 'partial' | 'failed';
export type AiStatus = 'queued' | 'analyzing' | 'ready' | 'failed';
export type OrganizeStatus = 'inbox' | 'organized';

export interface PdfPage {
  pageNumber: number;
  heading: string;
  paragraphs: Array<{ id: string; text: string }>;
}

export interface VideoTranscriptItem {
  id: string;
  startSec: number;
  endSec: number;
  speaker?: string;
  text: string;
}

export interface DocSection {
  id: string;
  heading: string;
  paragraphs: Array<{ id: string; text: string }>;
}

export interface SourcePreview {
  overview: {
    background: string;
    summary: string;
    takeaways: string[];
    keyMeta: Record<string, string>;
  };
  valueAssessment?: {
    coverageAndDepth: string;
    practicalValue: string;
    prerequisites: string;
    recommendation: 'deep_read' | 'selective_read' | 'read_later';
    recommendationLabel: string;
    selectiveSections?: string;
    libraryRelation: string;
  };
}

export interface SourceItem {
  id: string;
  title: string;
  url: string;
  normalizedUrl: string;
  fileHash?: string;
  type: SourceType;
  domain: string;
  author: string;
  publishedAt: string;
  importedAt: string;
  parseStatus: ParseStatus;
  parseError?: string;
  aiStatus: AiStatus;
  aiError?: string;
  organizeStatus: OrganizeStatus;
  deletedAt?: string;
  contentVersion: number;
  topicIds: string[];
  recommendedTopicIds: string[];
  tags: string[];
  recommendedTags: string[];
  preview?: SourcePreview;
  pdfPages?: PdfPage[];
  video?: {
    durationSec: number;
    platform: string;
    chapters: Array<{ title: string; startSec: number }>;
    transcript: VideoTranscriptItem[];
  };
  sections?: DocSection[];
}

export interface AnchorLocator {
  sourceId: string;
  sourceTitle: string;
  sourceType: SourceType;
  contentVersion: number;
  locatorType: 'pdf_page' | 'section' | 'timestamp';
  locatorValue: string;
  locatorLabel: string;
  quote: string;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface HighlightAnnotation {
  id: string;
  sourceId: string;
  anchor: AnchorLocator;
  color: HighlightColor;
  noteText: string;
  createdAt: string;
  linkedNoteId?: string;
}

export type RelationType = 'similar' | 'prerequisite' | 'complementary' | 'overlap' | 'conflict';

export interface KnowledgeRelation {
  id: string;
  fromSourceId: string;
  targetType: 'source' | 'note';
  targetId: string;
  relationType: RelationType;
  reason: string;
  evidence: string;
  sourceQuote?: string;
  sourceLocator?: string;
  targetQuote?: string;
  targetLocator?: string;
  status: 'confirmed' | 'suggested' | 'dismissed';
  confidence: 'high' | 'medium';
}

export interface NoteVersion {
  version: number;
  content: string;
  summary: string;
  createdAt: string;
  kind: 'formal_save' | 'ai_diff_confirmed' | 'restored';
}

export interface PendingAiEdit {
  id: string;
  prompt: string;
  summary: string;
  proposedContent: string;
  createdAt: string;
}

export interface SimulatedRemoteConflict {
  baseVersion: number;
  remoteVersion: number;
  remoteContent: string;
  remoteUpdatedAt: string;
  remoteSourceLabel: string;
}

export interface NoteWorkingDraft {
  title: string;
  content: string;
  updatedAt: string;
  baseVersion: number;
}

export interface NoteDocument {
  id: string;
  title: string;
  content: string;
  status: 'draft' | 'formal';
  topicIds: string[];
  tags: string[];
  linkedSourceIds: string[];
  linkedTaskId?: string;
  templateId?: string;
  citations?: EvidenceCitation[];
  updatedAt: string;
  currentVersion: number;
  versions: NoteVersion[];
  workingDraft?: NoteWorkingDraft;
  pendingAiEdit?: PendingAiEdit;
  simulatedRemoteConflict?: SimulatedRemoteConflict;
}

export interface NoteTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  content: string;
  isCustom?: boolean;
}

export interface QuickPrompt {
  id: string;
  name: string;
  description: string;
  promptTemplate: string;
  scopeHint: 'reader' | 'note' | 'agent' | 'all';
  isCustom?: boolean;
}

export type ProvenanceType = 'source_fact' | 'cross_synthesis' | 'ai_inference';

export interface EvidenceCitation {
  id: string;
  index: number;
  sourceScope: 'personal_source' | 'personal_note' | 'public_web';
  targetId?: string;
  title: string;
  locatorLabel: string;
  quote: string;
  url?: string;
}

export interface ReportTableRow {
  cells: string[];
  provenance: ProvenanceType;
  citationIds: string[];
}

export interface ReportBlock {
  id: string;
  kind: 'heading' | 'paragraph' | 'table' | 'callout';
  level?: 2 | 3;
  text?: string;
  provenance?: ProvenanceType;
  citationIds?: string[];
  table?: {
    headers: string[];
    rows: ReportTableRow[];
  };
}

export type StepStatus = 'pending' | 'running' | 'completed' | 'reused' | 'retrying' | 'failed';

export interface TaskStep {
  id: string;
  index: number;
  title: string;
  description: string;
  status: StepStatus;
  toolName?: string;
  durationSec?: number;
  evidenceCards?: Array<{
    title: string;
    snippet: string;
    sourceBadge: string;
  }>;
  appliedDirectiveIds?: string[];
}

export interface TaskDirective {
  id: string;
  text: string;
  createdAt: string;
  status: 'received' | 'applied';
  appliedAtStepIndex?: number;
  appliedNote?: string;
}

export type AgentScope = 'source' | 'topic' | 'personal' | 'web' | 'hybrid';
export type ModelTier = 'auto' | 'fast' | 'deep';

export interface ResearchTask {
  id: string;
  title: string;
  prompt: string;
  topicId?: string;
  sourceId?: string;
  selectedSourceIds?: string[];
  attachedAnchor?: AnchorLocator;
  conversationId?: string;
  scope: AgentScope;
  modelTier: ModelTier;
  modelUsed: string;
  modelNotice?: string;
  status: 'planning' | 'running' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
  planSteps: Array<{
    id: string;
    title: string;
    description: string;
    included: boolean;
  }>;
  steps: TaskStep[];
  directives: TaskDirective[];
  reportTitle: string;
  reportBlocks: ReportBlock[];
  citations: EvidenceCitation[];
  usedMemoryIds: string[];
  usedNoteIds: string[];
  savedAsNoteId?: string;
  draftNoteId?: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachedAnchor?: AnchorLocator;
  contextUsed?: {
    scopeLabel: string;
    sourceNames: string[];
    noteNames: string[];
    memoryLabels: string[];
    webUsed: boolean;
  };
  linkedTaskId?: string;
  modelLabel?: string;
  citations?: EvidenceCitation[];
}

export interface AgentConversation {
  id: string;
  title: string;
  contextType: 'source' | 'topic' | 'global';
  contextId?: string;
  selectedSourceIds?: string[];
  scope: AgentScope;
  modelTier: ModelTier;
  pinned?: boolean;
  messages: AgentMessage[];
  updatedAt: string;
}

export interface RecentActivityItem {
  id: string;
  kind: 'source' | 'note';
  targetId: string;
  title: string;
  locatorLabel: string;
  pdfPage?: number;
  videoSec?: number;
  sectionId?: string;
  progressPercent?: number;
  updatedAt: string;
}

export interface HabitSuggestion {
  id: string;
  category: 'preference' | 'habit' | 'focus';
  title: string;
  detail: string;
  sourceLabel: string;
  sourceRefId: string;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  category: 'preference' | 'habit' | 'focus';
  title: string;
  detail: string;
  sourceLabel: string;
  sourceType: 'note' | 'conversation' | 'task';
  sourceRefId?: string;
  enabled: boolean;
  createdAt: string;
  isNew?: boolean;
}

export interface NotificationItem {
  id: string;
  kind: 'task_completed' | 'task_failed' | 'export_conflict' | 'memory_added' | 'parse_failed';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  targetRoute: {
    view: AppView;
    entityId?: string;
    subTab?: string;
  };
}

export interface ByokProvider {
  id: string;
  providerName: string;
  keyMask: string;
  enabled: boolean;
  defaultModel: string;
  addedAt: string;
}

export interface ExportItemConfig {
  id: string;
  itemType: 'note' | 'report' | 'summary';
  refId: string;
  title: string;
  isDraft: boolean;
  selected: boolean;
  topicPath: string;
  targetPath: string;
  customPath?: string;
  hasRemoteConflict?: boolean;
  remoteContent?: string;
  localContent: string;
  conflictResolution?: 'pending' | 'keep_remote' | 'overwrite_remote' | 'save_as_new';
}

export interface ExportConfig {
  githubConnected: boolean;
  repoFullName: string;
  branch: string;
  rootDir: string;
  pathMode: 'by_topic' | 'flat';
  lastPreviewedAt?: string;
  items: ExportItemConfig[];
}

export type NoteEditorMode = 'single' | 'split';
export type ReaderFontSize = 'normal' | 'large' | 'xlarge';
export type ReaderWidth = 'medium' | 'wide';

export interface AppSettings {
  theme: 'light' | 'dark';
  defaultModelTier: ModelTier;
  usePlatformDefault: boolean;
  defaultNoteEditorMode: NoteEditorMode;
  readerFontSize: ReaderFontSize;
  readerWidth: ReaderWidth;
  byokProviders: ByokProvider[];
}

export interface KnowviaState {
  isAuthenticated: boolean;
  user: UserAccount;
  topics: TopicFolder[];
  sources: SourceItem[];
  highlights: HighlightAnnotation[];
  relations: KnowledgeRelation[];
  notes: NoteDocument[];
  templates: NoteTemplate[];
  quickPrompts: QuickPrompt[];
  tasks: ResearchTask[];
  conversations: AgentConversation[];
  memories: MemoryItem[];
  pendingHabitSuggestions: HabitSuggestion[];
  recentActivities: RecentActivityItem[];
  notifications: NotificationItem[];
  exportConfig: ExportConfig;
  settings: AppSettings;
}
