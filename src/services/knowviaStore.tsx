import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  KnowviaState,
  AppView,
  SettingsTab,
  SourceItem,
  SourceType,
  HighlightColor,
  AnchorLocator,
  RelationType,
  NoteDocument,
  NoteWorkingDraft,
  AgentScope,
  ModelTier,
  ResearchTask,
  MemoryItem,
  ExportItemConfig,
  ByokProvider,
  QuickPrompt,
  NoteTemplate,
  EvidenceCitation,
  HabitSuggestion,
  RecentActivityItem,
} from '../domain/types';
import { createSeedState } from '../data/seedData';
import {
  formatNow,
  genId,
  maskApiKey,
  normalizeUrl,
  reportBlocksToMarkdown,
  getTopicPathLabel,
  getTopicMemberSources,
} from '../utils/helpers';
import {
  buildScopedAssistantMessage,
  buildScopedCompletedReportBlocks,
  buildScopedResearchDraft,
  resolveScopedMatches,
} from './scopedRetrieval';

const STORAGE_KEY = 'knowvia_prototype_state_v3';
const WORKING_DRAFTS_SESSION_KEY = 'knowvia_tab_working_drafts_v1';

function loadTabWorkingDrafts(): Record<string, NoteWorkingDraft> {
  try {
    const raw = sessionStorage.getItem(WORKING_DRAFTS_SESSION_KEY);
    if (raw) return JSON.parse(raw) as Record<string, NoteWorkingDraft>;
  } catch {
    // ignore
  }
  return {};
}

function saveTabWorkingDrafts(notes: NoteDocument[]) {
  try {
    const map: Record<string, NoteWorkingDraft> = {};
    for (const n of notes) {
      if (n.status === 'formal' && n.workingDraft) {
        map[n.id] = n.workingDraft;
      }
    }
    sessionStorage.setItem(WORKING_DRAFTS_SESSION_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function stripTabLocalNoteFields(note: NoteDocument): NoteDocument {
  const { workingDraft: _wd, simulatedRemoteConflict: _sc, ...persisted } = note;
  return persisted;
}

function readDiskState(): KnowviaState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KnowviaState;
    if (parsed && parsed.user && Array.isArray(parsed.sources) && Array.isArray(parsed.tasks)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function syncNoteActivitiesWithNotes(
  activities: RecentActivityItem[],
  notes: NoteDocument[]
): RecentActivityItem[] {
  return activities.map((act) => {
    if (act.kind !== 'note') return act;
    const note = notes.find((n) => n.id === act.targetId);
    if (!note) return act;
    const expectedLabel =
      note.status === 'formal'
        ? `正式笔记 v${note.currentVersion}`
        : `笔记草稿${note.citations?.length ? ` · 含 ${note.citations.length} 处可核验引用` : ''}`;
    return {
      ...act,
      title: note.title,
      locatorLabel: expectedLabel,
      progressPercent: note.status === 'formal' ? 100 : act.progressPercent ?? 55,
    };
  });
}

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'memory';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export interface RouteState {
  view: AppView;
  entityId?: string;
  settingsTab?: SettingsTab;
  readerPage?: number;
  readerTimestamp?: number;
  readerSectionId?: string;
}

export interface DuplicateMatch {
  input: string;
  existingSource: SourceItem;
}

export interface ImportInputItem {
  title?: string;
  url: string;
  type: SourceType;
  simulateFail?: boolean;
}

interface KnowviaContextValue {
  state: KnowviaState;
  route: RouteState;
  navigate: (next: RouteState) => void;
  agentDrawerOpen: boolean;
  setAgentDrawerOpen: (open: boolean) => void;
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  pendingAgentAnchor: AnchorLocator | null;
  setPendingAgentAnchor: (anchor: AnchorLocator | null) => void;
  conversationAnchors: Record<string, AnchorLocator | null>;
  setConversationAnchor: (convId: string, anchor: AnchorLocator | null) => void;
  conversationDrafts: Record<string, string>;
  setConversationDraft: (convId: string, text: string) => void;
  contextRailSignal: { view: AppView; tab: string; ts: number } | null;
  requestContextRail: (view: AppView, tab: string) => void;
  recordSourceProgress: (
    sourceId: string,
    patch: {
      pdfPage?: number;
      videoSec?: number;
      sectionId?: string;
      locatorLabel: string;
      progressPercent?: number;
    }
  ) => void;
  recordNoteActivity: (noteId: string, locatorLabel?: string) => void;
  importModalOpen: boolean;
  importDefaultTopicId: string | null;
  openImportModal: (defaultTopicId?: string | null) => void;
  closeImportModal: () => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toasts: ToastNotice[];
  pushToast: (toast: Omit<ToastNotice, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Derived selectors (guaranteed single source of truth)
  inboxSources: SourceItem[];
  activeSources: SourceItem[];
  deletedSources: SourceItem[];
  unreadNotificationCount: number;

  // Auth & workspace
  loginDemo: (email?: string, name?: string) => void;
  logoutToAuthPage: () => void;
  resetDemoData: () => void;

  // Sources & Inbox
  importSources: (
    items: ImportInputItem[],
    topicIds: string[],
    tags: string[]
  ) => { created: SourceItem[]; duplicates: DuplicateMatch[] };
  attachSourceToTopic: (sourceId: string, topicId: string) => void;
  organizeSources: (sourceIds: string[], topicIds?: string[], tags?: string[], mode?: 'assign' | 'ai_recommended' | 'unclassified') => void;
  moveBackToInbox: (sourceId: string) => void;
  updateSourceTopicsAndTags: (sourceId: string, topicIds: string[], tags: string[]) => void;
  retryParseSource: (sourceId: string) => void;
  supplyManualContent: (sourceId: string, text: string) => void;
  softDeleteSource: (sourceId: string) => void;
  restoreSource: (sourceId: string) => void;

  // Topics
  createTopic: (name: string, parentId: string | null, description: string, icon?: string) => string;
  togglePinTopic: (topicId: string) => void;

  // Highlights & Relations
  addHighlight: (
    anchor: AnchorLocator,
    color: HighlightColor,
    noteText: string,
    destination: 'annotation_only' | 'append_note' | 'new_note',
    targetNoteId?: string
  ) => void;
  deleteHighlight: (highlightId: string) => void;
  updateRelationStatus: (relationId: string, status: 'confirmed' | 'dismissed', newType?: RelationType) => void;

  // Notes
  createNote: (params: {
    title: string;
    content: string;
    status: 'draft' | 'formal';
    topicIds: string[];
    tags?: string[];
    linkedSourceIds?: string[];
    linkedTaskId?: string;
    templateId?: string;
    citations?: EvidenceCitation[];
  }) => string;
  generateSupplementDraftFromComparison: (relationId: string) => string;
  updateNoteDraftBuffer: (noteId: string, title: string, content: string, topicIds?: string[], tags?: string[]) => void;
  discardNoteWorkingDraft: (noteId: string) => void;
  saveFormalNote: (noteId: string, summary: string) => { conflict: boolean };
  requestAiNoteEdit: (noteId: string, prompt: string) => void;
  acceptAiNoteEdit: (noteId: string) => void;
  rejectAiNoteEdit: (noteId: string) => void;
  restoreNoteVersion: (noteId: string, versionNumber: number) => void;
  triggerSimulatedNoteConflict: (noteId: string) => void;
  resolveNoteConflict: (
    noteId: string,
    strategy: 'keep_mine' | 'keep_remote' | 'merge_both' | 'save_mine_as_new'
  ) => void;
  addCustomTemplate: (tpl: Omit<NoteTemplate, 'id' | 'isCustom'>) => void;
  addCustomQuickPrompt: (qp: Omit<QuickPrompt, 'id' | 'isCustom'>) => void;

  // Agent & Research Tasks
  openContextAgent: (params: {
    contextType: 'source' | 'topic' | 'global';
    contextId?: string;
    anchor?: AnchorLocator | null;
    prefillPrompt?: string;
  }) => void;
  createConversation: (params: {
    title?: string;
    contextType: 'source' | 'topic' | 'global';
    contextId?: string;
    selectedSourceIds?: string[];
    scope?: AgentScope;
    initialMessage?: { text: string; anchor?: AnchorLocator | null };
  }) => string;
  togglePinConversation: (convId: string) => void;
  renameConversation: (convId: string, title: string) => void;
  deleteConversation: (convId: string) => void;
  saveChatReplyAsDraftNote: (convId: string, msgId: string) => string;
  updateConversationConfig: (
    convId: string,
    patch: { scope?: AgentScope; modelTier?: ModelTier; selectedSourceIds?: string[] }
  ) => void;
  sendAgentMessage: (convId: string, text: string, anchor?: AnchorLocator | null) => void;
  createResearchTask: (params: {
    title: string;
    prompt: string;
    topicId?: string;
    sourceId?: string;
    selectedSourceIds?: string[];
    anchor?: AnchorLocator | null;
    conversationId?: string;
    scope: AgentScope;
    modelTier: ModelTier;
    startImmediately?: boolean;
  }) => string;
  updateTaskPlan: (
    taskId: string,
    planSteps: ResearchTask['planSteps'],
    scope?: AgentScope,
    modelTier?: ModelTier
  ) => void;
  startResearchTask: (taskId: string) => boolean;
  advanceRunningTaskStep: (taskId: string) => void;
  addTaskDirective: (taskId: string, text: string) => void;
  resumeFailedTask: (taskId: string) => void;
  adoptTaskToDraftNote: (taskId: string) => string;
  saveTaskAsFormalNote: (taskId: string) => string;
  triggerTaskModelNotice: (taskId: string) => void;

  // Memory & Opt-in Habit Suggestions
  toggleMemory: (id: string) => void;
  updateMemory: (id: string, title: string, detail: string) => void;
  deleteMemory: (id: string) => void;
  addMemory: (item: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  acceptHabitSuggestion: (id: string) => void;
  dismissHabitSuggestion: (id: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Settings & Export
  toggleTheme: () => void;
  updateModelSettings: (patch: { defaultModelTier?: ModelTier; usePlatformDefault?: boolean }) => void;
  updateNoteEditorMode: (mode: 'single' | 'split') => void;
  updateReaderAppearance: (patch: { readerFontSize?: 'normal' | 'large' | 'xlarge'; readerWidth?: 'medium' | 'wide' }) => void;
  demoDrawerOpen: boolean;
  setDemoDrawerOpen: (open: boolean) => void;
  addByokProvider: (providerName: string, rawKey: string, defaultModel: string) => void;
  toggleByokProvider: (id: string) => void;
  deleteByokProvider: (id: string) => void;
  updateExportSettings: (patch: Partial<KnowviaState['exportConfig']>) => void;
  toggleExportItem: (id: string) => void;
  updateExportItemPath: (id: string, customPath: string) => void;
  resolveExportConflict: (
    id: string,
    resolution: NonNullable<ExportItemConfig['conflictResolution']>
  ) => void;
  runExportPreview: () => void;
}

const KnowviaContext = createContext<KnowviaContextValue | null>(null);

function loadInitialState(): KnowviaState {
  const seed = createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as KnowviaState;
      if (parsed && parsed.user && Array.isArray(parsed.sources) && Array.isArray(parsed.tasks)) {
        if (!parsed.settings.defaultNoteEditorMode) parsed.settings.defaultNoteEditorMode = 'single';
        if (!parsed.settings.readerFontSize) parsed.settings.readerFontSize = 'normal';
        if (!parsed.settings.readerWidth) parsed.settings.readerWidth = 'medium';
        if (!Array.isArray(parsed.recentActivities)) parsed.recentActivities = seed.recentActivities;
        if (!Array.isArray(parsed.pendingHabitSuggestions)) parsed.pendingHabitSuggestions = [];

        // Non-destructive additive hydration for enriched seed demo data (never overwrites user edits!)
        const seedAnt = seed.sources.find((s) => s.id === 'src-inbox-5-analyzing');
        if (seedAnt) {
          parsed.sources = parsed.sources.map((s) => {
            if (s.id === 'src-inbox-5-analyzing' && !s.preview) {
              return {
                ...s,
                aiStatus: 'ready',
                preview: seedAnt.preview,
                sections:
                  s.sections && s.sections.length >= (seedAnt.sections?.length || 1)
                    ? s.sections
                    : seedAnt.sections,
              };
            }
            return s;
          });
        }

        // Merge newly added seed relations and quote evidence without overwriting user status changes
        const existingRelIds = new Set(parsed.relations.map((r) => r.id));
        const enrichedExistingRels = parsed.relations.map((r) => {
          const seedRel = seed.relations.find((sr) => sr.id === r.id);
          if (seedRel && !r.sourceQuote && seedRel.sourceQuote) {
            return {
              ...r,
              sourceQuote: seedRel.sourceQuote,
              sourceLocator: seedRel.sourceLocator,
              targetQuote: seedRel.targetQuote,
              targetLocator: seedRel.targetLocator,
            };
          }
          return r;
        });
        const missingSeedRels = seed.relations.filter((sr) => !existingRelIds.has(sr.id));
        parsed.relations = [...missingSeedRels, ...enrichedExistingRels];

        // Fill in citations on seed draft note if absent
        const seedDraft = seed.notes.find((n) => n.id === 'note-hf-draft-temp');
        if (seedDraft?.citations) {
          parsed.notes = parsed.notes.map((n) =>
            n.id === 'note-hf-draft-temp' && (!n.citations || n.citations.length === 0)
              ? { ...n, citations: seedDraft.citations }
              : n
          );
        }

        // Rehydrate tab-local working drafts from sessionStorage (isolated per tab!)
        const tabDrafts = loadTabWorkingDrafts();
        parsed.notes = parsed.notes.map((n) => {
          const clean = stripTabLocalNoteFields(n);
          if (clean.status === 'formal' && tabDrafts[clean.id]) {
            return { ...clean, workingDraft: tabDrafts[clean.id] };
          }
          return clean;
        });

        parsed.recentActivities = syncNoteActivitiesWithNotes(parsed.recentActivities, parsed.notes);
        return parsed;
      }
    }
  } catch {
    // fallback to seed
  }
  const tabDrafts = loadTabWorkingDrafts();
  seed.notes = seed.notes.map((n) =>
    n.status === 'formal' && tabDrafts[n.id] ? { ...n, workingDraft: tabDrafts[n.id] } : n
  );
  seed.recentActivities = syncNoteActivitiesWithNotes(seed.recentActivities, seed.notes);
  return seed;
}

export const KnowviaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<KnowviaState>(loadInitialState);
  const [route, setRoute] = useState<RouteState>({ view: 'home' });
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>('conv-cardio');
  const [conversationAnchors, setConversationAnchors] = useState<
    Record<string, AnchorLocator | null>
  >({});
  const [conversationDrafts, setConversationDrafts] = useState<Record<string, string>>({});
  const [contextRailSignal, setContextRailSignal] = useState<{
    view: AppView;
    tab: string;
    ts: number;
  } | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importDefaultTopicId, setImportDefaultTopicId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [demoDrawerOpen, setDemoDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const routeRef = useRef(route);
  routeRef.current = route;
  const activeConvIdRef = useRef(activeConversationId);
  activeConvIdRef.current = activeConversationId;

  // Cross-tab protection refs: track previous committed state and each note's loaded base version in this tab
  const prevPersistedStateRef = useRef<KnowviaState>(state);
  const tabNoteBaseVersionsRef = useRef<Record<string, number>>(
    Object.fromEntries(
      state.notes.map((n) => [n.id, n.workingDraft?.baseVersion ?? n.currentVersion])
    )
  );
  const skipNextDiskWriteRef = useRef(false);

  const setConversationAnchor = useCallback((convId: string, anchor: AnchorLocator | null) => {
    setConversationAnchors((prev) => {
      if ((prev[convId] ?? null) === anchor) return prev;
      return { ...prev, [convId]: anchor };
    });
  }, []);

  const pendingAgentAnchor = activeConversationId
    ? conversationAnchors[activeConversationId] ?? null
    : null;

  const setPendingAgentAnchor = useCallback((anchor: AnchorLocator | null) => {
    const cid = activeConvIdRef.current;
    if (!cid) return;
    setConversationAnchors((prev) => ({ ...prev, [cid]: anchor }));
  }, []);

  const setConversationDraft = useCallback((convId: string, text: string) => {
    setConversationDrafts((prev) => {
      if (prev[convId] === text) return prev;
      return { ...prev, [convId]: text };
    });
  }, []);

  const requestContextRail = useCallback((view: AppView, tab: string) => {
    setContextRailSignal({ view, tab, ts: Date.now() });
  }, []);

  const recordSourceProgress = useCallback(
    (
      sourceId: string,
      patch: {
        pdfPage?: number;
        videoSec?: number;
        sectionId?: string;
        locatorLabel: string;
        progressPercent?: number;
      }
    ) => {
      setState((prev) => {
        const src = prev.sources.find((s) => s.id === sourceId);
        if (!src) return prev;
        const item: RecentActivityItem = {
          id: `act-src-${sourceId}`,
          kind: 'source',
          targetId: sourceId,
          title: src.title,
          locatorLabel: patch.locatorLabel,
          pdfPage: patch.pdfPage,
          videoSec: patch.videoSec,
          sectionId: patch.sectionId,
          progressPercent: patch.progressPercent,
          updatedAt: '刚刚',
        };
        const rest = prev.recentActivities.filter(
          (a) => !(a.kind === 'source' && a.targetId === sourceId)
        );
        return {
          ...prev,
          recentActivities: [item, ...rest].slice(0, 8),
        };
      });
    },
    []
  );

  const recordNoteActivity = useCallback((noteId: string, locatorLabel?: string) => {
    setState((prev) => {
      const note = prev.notes.find((n) => n.id === noteId);
      if (!note) return prev;
      const item: RecentActivityItem = {
        id: `act-note-${noteId}`,
        kind: 'note',
        targetId: noteId,
        title: note.title,
        locatorLabel:
          locatorLabel ||
          (note.status === 'formal' ? `正式笔记 v${note.currentVersion}` : '笔记草稿 · 继续编辑'),
        progressPercent: note.status === 'formal' ? 100 : 60,
        updatedAt: '刚刚',
      };
      const rest = prev.recentActivities.filter(
        (a) => !(a.kind === 'note' && a.targetId === noteId)
      );
      return {
        ...prev,
        recentActivities: [item, ...rest].slice(0, 8),
      };
    });
  }, []);

  // Cross-tab safe persistence: merge ONLY changed slices onto latest disk state (never clobber another tab!)
  useEffect(() => {
    saveTabWorkingDrafts(state.notes);

    if (skipNextDiskWriteRef.current) {
      skipNextDiskWriteRef.current = false;
      prevPersistedStateRef.current = state;
      return;
    }

    const prev = prevPersistedStateRef.current;
    if (prev === state) {
      // Initial mount: ensure storage exists without overwriting if another tab already populated it
      try {
        if (!localStorage.getItem(STORAGE_KEY)) {
          const cleanInit: KnowviaState = {
            ...state,
            notes: state.notes.map(stripTabLocalNoteFields),
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanInit));
        }
      } catch {
        // ignore
      }
      return;
    }

    const changedKeys = (Object.keys(state) as Array<keyof KnowviaState>).filter(
      (k) => state[k] !== prev[k]
    );

    if (changedKeys.length === 0) return;

    // Check whether notes changed ONLY in tab-local fields (workingDraft / simulatedRemoteConflict)
    const persistedNotesChanged =
      changedKeys.includes('notes') &&
      JSON.stringify(state.notes.map(stripTabLocalNoteFields)) !==
        JSON.stringify(prev.notes.map(stripTabLocalNoteFields));

    const effectiveKeys = changedKeys.filter((k) =>
      k === 'notes' ? persistedNotesChanged : true
    );

    prevPersistedStateRef.current = state;

    if (effectiveKeys.length === 0) return;

    try {
      const disk = readDiskState();
      const base: KnowviaState = disk
        ? { ...disk }
        : { ...prev, notes: prev.notes.map(stripTabLocalNoteFields) };

      for (const key of effectiveKeys) {
        if (key === 'settings') {
          const nextSettings = { ...base.settings };
          const sKeys = Object.keys(state.settings) as Array<keyof KnowviaState['settings']>;
          for (const sk of sKeys) {
            if (state.settings[sk] !== prev.settings[sk]) {
              (nextSettings as Record<string, unknown>)[sk] = state.settings[sk];
            }
          }
          base.settings = nextSettings;
        } else if (key === 'notes') {
          const prevCleanMap = new Map(
            prev.notes.map((n) => [n.id, JSON.stringify(stripTabLocalNoteFields(n))])
          );
          const diskNotes = [...(base.notes || [])];

          for (const nextNoteRaw of state.notes) {
            const nextNote = stripTabLocalNoteFields(nextNoteRaw);
            const nextStr = JSON.stringify(nextNote);
            const prevStr = prevCleanMap.get(nextNote.id);
            if (prevStr === nextStr) continue;

            const diskIdx = diskNotes.findIndex((dn) => dn.id === nextNote.id);
            if (diskIdx === -1) {
              diskNotes.unshift(nextNote);
            } else {
              const diskNote = diskNotes[diskIdx];
              // Never overwrite a newer formal version saved by another tab with a stale lower version
              if (nextNote.currentVersion >= diskNote.currentVersion) {
                diskNotes[diskIdx] = nextNote;
              }
            }
          }
          base.notes = diskNotes;
        } else if (key === 'recentActivities') {
          // Merge latest changed activity items onto disk activities and sync note versions from disk.notes
          const prevActIds = new Set(prev.recentActivities.map((a) => `${a.id}:${a.locatorLabel}:${a.updatedAt}`));
          const newOrUpdated = state.recentActivities.filter(
            (a) => !prevActIds.has(`${a.id}:${a.locatorLabel}:${a.updatedAt}`)
          );
          const rest = (base.recentActivities || []).filter(
            (a) => !newOrUpdated.some((u) => u.kind === a.kind && u.targetId === a.targetId)
          );
          base.recentActivities = syncNoteActivitiesWithNotes(
            [...newOrUpdated, ...rest].slice(0, 8),
            base.notes
          );
        } else if (key === 'exportConfig') {
          const diskItems = [...(base.exportConfig?.items || [])];
          const prevExpMap = new Map(
            prev.exportConfig.items.map((i) => [i.id, JSON.stringify(i)])
          );
          for (const item of state.exportConfig.items) {
            if (prevExpMap.get(item.id) === JSON.stringify(item)) continue;
            const idx = diskItems.findIndex(
              (di) => di.id === item.id || (di.itemType === item.itemType && di.refId === item.refId)
            );
            if (idx === -1) {
              diskItems.unshift(item);
            } else {
              diskItems[idx] = item;
            }
          }
          base.exportConfig = {
            ...base.exportConfig,
            githubConnected:
              state.exportConfig.githubConnected !== prev.exportConfig.githubConnected
                ? state.exportConfig.githubConnected
                : base.exportConfig.githubConnected,
            repoFullName:
              state.exportConfig.repoFullName !== prev.exportConfig.repoFullName
                ? state.exportConfig.repoFullName
                : base.exportConfig.repoFullName,
            branch:
              state.exportConfig.branch !== prev.exportConfig.branch
                ? state.exportConfig.branch
                : base.exportConfig.branch,
            rootDir:
              state.exportConfig.rootDir !== prev.exportConfig.rootDir
                ? state.exportConfig.rootDir
                : base.exportConfig.rootDir,
            pathMode:
              state.exportConfig.pathMode !== prev.exportConfig.pathMode
                ? state.exportConfig.pathMode
                : base.exportConfig.pathMode,
            lastPreviewedAt:
              state.exportConfig.lastPreviewedAt !== prev.exportConfig.lastPreviewedAt
                ? state.exportConfig.lastPreviewedAt
                : base.exportConfig.lastPreviewedAt,
            items: diskItems,
          };
        } else {
          (base as unknown as Record<string, unknown>)[key] = state[key];
        }
      }

      // Always keep Home recentActivities note versions consistent with base.notes
      base.recentActivities = syncNoteActivitiesWithNotes(base.recentActivities || [], base.notes);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
    } catch {
      // ignore storage quota
    }
  }, [state]);

  // Listen to cross-tab storage updates without clobbering this tab's stale baseVersions or unsaved working drafts
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const disk = JSON.parse(e.newValue) as KnowviaState;
        if (!disk || !Array.isArray(disk.notes)) return;
        skipNextDiskWriteRef.current = true;
        setState((prev) => {
          // Keep existing loaded notes' in-tab versions intact so stale Tab B detects conflicts when saving!
          // Only append newly created notes from other tabs and sync theme/non-conflicting metadata.
          const existingIds = new Set(prev.notes.map((n) => n.id));
          const brandNewNotes = disk.notes.filter((dn) => !existingIds.has(dn.id));
          for (const bn of brandNewNotes) {
            if (tabNoteBaseVersionsRef.current[bn.id] === undefined) {
              tabNoteBaseVersionsRef.current[bn.id] = bn.currentVersion;
            }
          }
          return {
            ...prev,
            settings: {
              ...prev.settings,
              theme: disk.settings?.theme ?? prev.settings.theme,
            },
            notes: brandNewNotes.length > 0 ? [...brandNewNotes, ...prev.notes] : prev.notes,
          };
        });
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastNotice, 'id'>) => {
      const id = genId('toast');
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const duration = toast.kind === 'memory' ? 7500 : 4800;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    []
  );

  const navigate = useCallback((next: RouteState) => {
    setRoute(next);
  }, []);

  const openImportModal = useCallback((defaultTopicId?: string | null) => {
    setImportDefaultTopicId(defaultTopicId ?? null);
    setImportModalOpen(true);
  }, []);

  const closeImportModal = useCallback(() => {
    setImportModalOpen(false);
  }, []);

  // Derived selectors (exact consistency everywhere)
  const activeSources = state.sources.filter((s) => !s.deletedAt);
  const deletedSources = state.sources.filter((s) => Boolean(s.deletedAt));
  const inboxSources = activeSources.filter((s) => s.organizeStatus === 'inbox');
  const unreadNotificationCount = state.notifications.filter((n) => !n.read).length;

  // Auth
  const loginDemo = useCallback(
    (email?: string, name?: string) => {
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        user: {
          ...prev.user,
          email: email?.trim() || prev.user.email,
          name: name?.trim() || prev.user.name,
        },
      }));
      setRoute({ view: 'home' });
      pushToast({
        kind: 'success',
        title: '已进入你的私人知识工作空间',
        description: '平台默认模型已就绪，无需先配置 API Key 即可直接体验全部功能。',
      });
    },
    [pushToast]
  );

  const logoutToAuthPage = useCallback(() => {
    setState((prev) => ({ ...prev, isAuthenticated: false }));
  }, []);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const fresh = createSeedState();
    setState(fresh);
    setRoute({ view: 'home' });
    setActiveConversationId('conv-cardio');
    pushToast({
      kind: 'info',
      title: '演示数据已重置',
      description: '已恢复全部跨领域样本、任务状态与导出冲突场景。',
    });
  }, [pushToast]);

  // Sources & Import
  const importSources = useCallback(
    (items: ImportInputItem[], topicIds: string[], tags: string[]) => {
      const created: SourceItem[] = [];
      const duplicates: DuplicateMatch[] = [];
      const existingList = stateRef.current.sources.filter((s) => !s.deletedAt);

      for (const item of items) {
        const norm = normalizeUrl(item.url);
        const dup = existingList.find((s) => s.normalizedUrl === norm);
        if (dup) {
          duplicates.push({ input: item.url, existingSource: dup });
          continue;
        }
        const id = genId('src');
        const domain = norm.split('/')[0] || 'local-document';
        const inferredTitle =
          item.title?.trim() ||
          (item.type === 'pdf'
            ? `医学/研究 PDF 论文：${domain}`
            : item.type === 'video'
            ? `课程视频资料：${domain}`
            : `网页文章：${item.url.slice(0, 48)}`);

        const newSource: SourceItem = {
          id,
          title: inferredTitle,
          url: item.url.trim(),
          normalizedUrl: norm,
          type: item.type,
          domain,
          author: item.type === 'pdf' ? '学术期刊作者组' : item.type === 'video' ? '课程讲师' : domain,
          publishedAt: '2026-12-25',
          importedAt: formatNow(),
          parseStatus: 'parsing',
          aiStatus: 'queued',
          organizeStatus: 'inbox',
          contentVersion: 1,
          topicIds: [...topicIds],
          recommendedTopicIds: topicIds.length > 0 ? [...topicIds] : [item.type === 'pdf' ? 'topic-hf' : item.type === 'video' ? 'topic-tech' : 'topic-product'],
          tags: [...tags],
          recommendedTags: item.type === 'pdf' ? ['#待精读'] : ['#高价值'],
        };
        created.push(newSource);

        // Async simulation: parsing -> parsed/failed -> ai analyzing -> ready
        const willFail = Boolean(item.simulateFail || norm.includes('paywall') || norm.includes('uptodate') || norm.includes('restricted'));
        window.setTimeout(() => {
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) => {
              if (s.id !== id) return s;
              if (willFail) {
                return {
                  ...s,
                  parseStatus: 'failed',
                  parseError: '目标站点需要登录或存在防抓取限制（HTTP 403）。Knowvia 不绕过访问控制，已保留书签与原链接，支持手动粘贴补充正文。',
                  aiStatus: 'failed',
                  aiError: '尚未提取到可用正文，暂无法执行 AI 预览。',
                };
              }
              return {
                ...s,
                parseStatus: 'parsed',
                aiStatus: 'analyzing',
                pdfPages:
                  s.type === 'pdf'
                    ? [
                        {
                          pageNumber: 1,
                          heading: '第 1 页 · 摘要与核心研究结论',
                          paragraphs: [
                            {
                              id: `${id}-p1`,
                              text: `这是刚导入的 PDF 文档《${s.title}》的自动解析正文。你可以划词选中任意段落进行高亮、写批注、发起锚点锁定摘录或向右侧 Agent 提问。`,
                            },
                            {
                              id: `${id}-p2`,
                              text: '研究结果显示，在高风险人群中采用结构化随访与分步干预策略可显著降低 180 天不良事件发生率，并改善长期治疗依从性。',
                            },
                          ],
                        },
                      ]
                    : undefined,
                video:
                  s.type === 'video'
                    ? {
                        durationSec: 1240,
                        platform: '视频转录（原型模拟）',
                        chapters: [
                          { title: '01 · 核心问题定义', startSec: 0 },
                          { title: '02 · 关键方法与实操案例', startSec: 420 },
                        ],
                        transcript: [
                          {
                            id: `${id}-t1`,
                            startSec: 30,
                            endSec: 95,
                            speaker: '主讲人',
                            text: `欢迎来到《${s.title}》。本节核心在于把零散资料转化为带精确出处定位的长期个人知识。`,
                          },
                          {
                            id: `${id}-t2`,
                            startSec: 430,
                            endSec: 510,
                            speaker: '主讲人',
                            text: '点击任意时间戳都可以直接跳转到对应视频进度；选中转录段落保存摘录时，系统会锁定原始时间戳，不会因为后续拖动进度条而漂移。',
                          },
                        ],
                      }
                    : undefined,
                sections:
                  s.type === 'web' || s.type === 'doc'
                    ? [
                        {
                          id: `${id}-s1`,
                          heading: '一、核心观点摘录',
                          paragraphs: [
                            {
                              id: `${id}-wp1`,
                              text: `《${s.title}》已完成正文提取。相比传统只存不看的稍后读，Knowvia 会异步给出阅读价值评估与库内关联，并在你需要时把选段上下文直接交给 Agent。`,
                            },
                          ],
                        },
                      ]
                    : undefined,
              };
            }),
          }));

          if (!willFail) {
            window.setTimeout(() => {
              setState((prev) => ({
                ...prev,
                sources: prev.sources.map((s) =>
                  s.id !== id
                    ? s
                    : {
                        ...s,
                        aiStatus: 'ready',
                        preview: {
                          overview: {
                            background: '由 Knowvia 异步解析并生成两层 AI 预览（资料依然留在收件箱，等待你显式确认整理）。',
                            summary: `本文围绕《${s.title}》展开，结构清晰、论据相对完整，已自动匹配你个人资料库中的相近专题。`,
                            takeaways: [
                              '核心论点与你当前专题的研究主线高度相关。',
                              '建议先浏览核心结论段，再决定是否精读并沉淀为正式笔记。',
                            ],
                            keyMeta: {
                              解析状态: '已完成',
                              建议归类: s.recommendedTopicIds
                                .map((tid) => prev.topics.find((t) => t.id === tid)?.name)
                                .filter(Boolean)
                                .join(' / ') || '暂未指定',
                            },
                          },
                          valueAssessment: {
                            coverageAndDepth: '重点突出，兼顾背景与实操参考。',
                            practicalValue: '可直接补充进当前专题知识库。',
                            prerequisites: '具备对应领域基础概念即可顺畅阅读。',
                            recommendation: 'deep_read',
                            recommendationLabel: '值得精读（内容凝练，与近期学习主线匹配）',
                            libraryRelation: '与你个人库中已有笔记存在互补关系，建议归类后在专题内联合提问。',
                          },
                        },
                      }
                ),
              }));
            }, 2200);
          }
        }, 1600);
      }

      if (created.length > 0) {
        setState((prev) => ({
          ...prev,
          sources: [...created, ...prev.sources],
        }));
      }

      return { created, duplicates };
    },
    []
  );

  const attachSourceToTopic = useCallback(
    (sourceId: string, topicId: string) => {
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id === sourceId && !s.topicIds.includes(topicId)
            ? { ...s, topicIds: [...s.topicIds, topicId] }
            : s
        ),
      }));
      const topicName = stateRef.current.topics.find((t) => t.id === topicId)?.name || '目标专题';
      pushToast({
        kind: 'success',
        title: `已关联到专题「${topicName}」`,
        description: '保留原资料条目、已有笔记与整理状态，未生成重复副本。',
      });
    },
    [pushToast]
  );

  const organizeSources = useCallback(
    (
      sourceIds: string[],
      topicIds?: string[],
      tags?: string[],
      mode: 'assign' | 'ai_recommended' | 'unclassified' = 'assign'
    ) => {
      if (sourceIds.length === 0) return;
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) => {
          if (!sourceIds.includes(s.id)) return s;
          let nextTopics = s.topicIds;
          let nextTags = s.tags;
          if (mode === 'ai_recommended') {
            nextTopics = Array.from(new Set([...s.topicIds, ...s.recommendedTopicIds]));
            nextTags = Array.from(new Set([...s.tags, ...s.recommendedTags]));
          } else if (mode === 'assign') {
            if (topicIds) nextTopics = Array.from(new Set([...s.topicIds, ...topicIds]));
            if (tags) nextTags = Array.from(new Set([...s.tags, ...tags]));
          }
          return {
            ...s,
            topicIds: nextTopics,
            tags: nextTags,
            organizeStatus: 'organized',
          };
        }),
      }));
      pushToast({
        kind: 'success',
        title: `已完成 ${sourceIds.length} 条资料的显式整理`,
        description:
          mode === 'unclassified'
            ? '已确认保留在「全部资料」中（暂不强制分类）。'
            : '已移出收件箱并归入对应专题，随时可放回收件箱重新整理。',
      });
    },
    [pushToast]
  );

  const moveBackToInbox = useCallback(
    (sourceId: string) => {
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id === sourceId ? { ...s, organizeStatus: 'inbox' } : s
        ),
      }));
      pushToast({
        kind: 'info',
        title: '已放回收件箱重新整理',
        description: '原资料 ID、专题归类和已有批注笔记均保持不变。',
      });
    },
    [pushToast]
  );

  const updateSourceTopicsAndTags = useCallback((sourceId: string, topicIds: string[], tags: string[]) => {
    setState((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === sourceId ? { ...s, topicIds, tags } : s)),
    }));
  }, []);

  const retryParseSource = useCallback(
    (sourceId: string) => {
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id === sourceId
            ? { ...s, parseStatus: 'parsing', parseError: undefined, aiStatus: 'queued', aiError: undefined }
            : s
        ),
      }));
      pushToast({ kind: 'info', title: '正在重新尝试解析资料…' });

      window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          sources: prev.sources.map((s) => {
            if (s.id !== sourceId) return s;
            // If it's the UpToDate paywall demo item, honestly report still restricted unless manually supplied
            if (s.normalizedUrl.includes('uptodate')) {
              return {
                ...s,
                parseStatus: 'failed',
                parseError: '重试结果：目标站点仍需机构订阅登录（HTTP 403）。建议点击「手动补充正文」粘贴你合法拥有的段落。',
                aiStatus: 'failed',
                aiError: '暂无正文内容，无法执行 AI 预览。',
              };
            }
            return {
              ...s,
              parseStatus: 'parsed',
              aiStatus: 'ready',
            };
          }),
        }));
      }, 1400);
    },
    [pushToast]
  );

  const supplyManualContent = useCallback(
    (sourceId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const paragraphs = clean
        .split(/\n+/)
        .filter(Boolean)
        .map((p, idx) => ({ id: `${sourceId}-manual-${idx}`, text: p }));

      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id !== sourceId
            ? s
            : {
                ...s,
                parseStatus: 'parsed',
                parseError: undefined,
                aiStatus: 'analyzing',
                aiError: undefined,
                contentVersion: s.contentVersion + 1,
                sections: [
                  {
                    id: `${sourceId}-manual-sec`,
                    heading: '用户手动补充的正文内容',
                    paragraphs,
                  },
                ],
              }
        ),
      }));

      pushToast({
        kind: 'info',
        title: '已保存手动补充正文',
        description: '正在重新生成 AI 概览与阅读价值评估…',
      });

      window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          sources: prev.sources.map((s) =>
            s.id !== sourceId
              ? s
              : {
                  ...s,
                  aiStatus: 'ready',
                  preview: {
                    overview: {
                      background: '基于你手动补充的合法正文生成 AI 概览。',
                      summary: clean.slice(0, 140) + (clean.length > 140 ? '…' : ''),
                      takeaways: [
                        '已恢复全文检索、划词批注与专题 Agent 联合研究能力。',
                        '资料仍保留在收件箱，待你确认归类整理。',
                      ],
                      keyMeta: { 正文来源: '用户手动补充（版本 v' + s.contentVersion + '）' },
                    },
                    valueAssessment: {
                      coverageAndDepth: '覆盖你关心的核心临床/业务片段。',
                      practicalValue: '可直接纳入专题研究任务，与其他文献交叉核对。',
                      prerequisites: '无额外门槛。',
                      recommendation: 'deep_read',
                      recommendationLabel: '内容已可用，建议结合专题其他资料对照阅读',
                      libraryRelation: '现在可以重新从断点恢复此前受阻的 UpToDate 核对任务。',
                    },
                  },
                }
          ),
        }));
      }, 1500);
    },
    [pushToast]
  );

  const softDeleteSource = useCallback(
    (sourceId: string) => {
      const src = stateRef.current.sources.find((s) => s.id === sourceId);
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id === sourceId ? { ...s, deletedAt: formatNow() } : s
        ),
      }));
      pushToast({
        kind: 'warning',
        title: '资料已移至回收站（不影响已有笔记）',
        description: `引用《${src?.title.slice(0, 22) || '该资料'}》的正式笔记会完好保留，来源标注为「原资料已删除」，可在设置中随时恢复。`,
        actionLabel: '立即撤销恢复',
        onAction: () => {
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) =>
              s.id === sourceId ? { ...s, deletedAt: undefined } : s
            ),
          }));
        },
      });
    },
    [pushToast]
  );

  const restoreSource = useCallback(
    (sourceId: string) => {
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((s) =>
          s.id === sourceId ? { ...s, deletedAt: undefined } : s
        ),
      }));
      pushToast({
        kind: 'success',
        title: '已恢复资料并还原笔记引用关联',
      });
    },
    [pushToast]
  );

  // Topics
  const createTopic = useCallback(
    (name: string, parentId: string | null, description: string, icon = 'folder') => {
      const id = genId('topic');
      const colors = ['#2C4EC9', '#18794E', '#C93B5B', '#6D48D6', '#0E7490', '#A15A1B'];
      const accent = colors[stateRef.current.topics.length % colors.length];
      setState((prev) => ({
        ...prev,
        topics: [
          ...prev.topics,
          {
            id,
            name: name.trim(),
            parentId,
            description: description.trim() || '个人专题工作空间',
            accent,
            icon,
            pinned: true,
            createdAt: formatNow().slice(0, 10),
          },
        ],
      }));
      pushToast({ kind: 'success', title: `已创建专题「${name.trim()}」` });
      return id;
    },
    [pushToast]
  );

  const togglePinTopic = useCallback((topicId: string) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) => (t.id === topicId ? { ...t, pinned: !t.pinned } : t)),
    }));
  }, []);

  // Highlights & Relations
  const addHighlight = useCallback(
    (
      anchor: AnchorLocator,
      color: HighlightColor,
      noteText: string,
      destination: 'annotation_only' | 'append_note' | 'new_note',
      targetNoteId?: string
    ) => {
      const hlId = genId('hl');
      let linkedNoteId: string | undefined = undefined;

      setState((prev) => {
        let nextNotes = prev.notes;
        if (destination === 'append_note' && targetNoteId) {
          linkedNoteId = targetNoteId;
          nextNotes = prev.notes.map((n) => {
            if (n.id !== targetNoteId) return n;
            const existingCits = n.citations || [];
            const nextIdx = existingCits.length + 1;
            const newCit: EvidenceCitation = {
              id: genId('ncit'),
              index: nextIdx,
              sourceScope: 'personal_source',
              targetId: anchor.sourceId,
              title: anchor.sourceTitle,
              locatorLabel: anchor.locatorLabel,
              quote: anchor.quote,
            };
            const excerptWithCit = `\n\n> 「${anchor.quote}」 [${nextIdx}]\n> —— 出处：**${anchor.sourceTitle}**（${anchor.locatorLabel}）${
              noteText.trim() ? `\n\n**我的批注**：${noteText.trim()}` : ''
            }`;
            return {
              ...n,
              content: n.content + excerptWithCit,
              citations: [...existingCits, newCit],
              linkedSourceIds: Array.from(new Set([...n.linkedSourceIds, anchor.sourceId])),
              updatedAt: formatNow(),
            };
          });
        } else if (destination === 'new_note') {
          const newId = genId('note');
          linkedNoteId = newId;
          const src = prev.sources.find((s) => s.id === anchor.sourceId);
          const newCit: EvidenceCitation = {
            id: genId('ncit'),
            index: 1,
            sourceScope: 'personal_source',
            targetId: anchor.sourceId,
            title: anchor.sourceTitle,
            locatorLabel: anchor.locatorLabel,
            quote: anchor.quote,
          };
          const content = `# 摘录笔记：${anchor.sourceTitle.slice(0, 26)}\n\n> 「${anchor.quote}」 [1]\n> —— 出处：**${anchor.sourceTitle}**（${anchor.locatorLabel}）${
            noteText.trim() ? `\n\n**我的批注**：${noteText.trim()}` : ''
          }`;
          nextNotes = [
            {
              id: newId,
              title: `摘录笔记：${anchor.sourceTitle.slice(0, 26)}`,
              content,
              status: 'draft',
              topicIds: src?.topicIds || [],
              tags: ['#摘录'],
              linkedSourceIds: [anchor.sourceId],
              citations: [newCit],
              updatedAt: formatNow(),
              currentVersion: 1,
              versions: [
                {
                  version: 1,
                  content,
                  summary: '由阅读器摘录创建草稿',
                  createdAt: formatNow(),
                  kind: 'formal_save',
                },
              ],
            },
            ...prev.notes,
          ];
        }

        return {
          ...prev,
          notes: nextNotes,
          highlights: [
            {
              id: hlId,
              sourceId: anchor.sourceId,
              anchor,
              color,
              noteText: noteText.trim(),
              createdAt: formatNow(),
              linkedNoteId,
            },
            ...prev.highlights,
          ],
        };
      });

      pushToast({
        kind: 'success',
        title:
          destination === 'annotation_only'
            ? `已保存来源批注（锁定 ${anchor.locatorLabel}）`
            : destination === 'append_note'
            ? `已追加摘录到目标笔记（锁定 ${anchor.locatorLabel}）`
            : `已新建笔记草稿（锁定 ${anchor.locatorLabel}）`,
        description: '定位锚点已在选中瞬间冻结，未受后续页面滚动或播放进度影响。',
      });
    },
    [pushToast]
  );

  const deleteHighlight = useCallback((highlightId: string) => {
    setState((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((h) => h.id !== highlightId),
    }));
  }, []);

  const updateRelationStatus = useCallback(
    (relationId: string, status: 'confirmed' | 'dismissed', newType?: RelationType) => {
      setState((prev) => ({
        ...prev,
        relations: prev.relations.map((r) =>
          r.id === relationId
            ? { ...r, status, relationType: newType || r.relationType }
            : r
        ),
      }));
      pushToast({
        kind: 'info',
        title: status === 'confirmed' ? '已确认该知识关联' : '已移除该推荐关联',
      });
    },
    [pushToast]
  );

  // Notes
  const createNote = useCallback(
    (params: {
      title: string;
      content: string;
      status: 'draft' | 'formal';
      topicIds: string[];
      tags?: string[];
      linkedSourceIds?: string[];
      linkedTaskId?: string;
      templateId?: string;
      citations?: EvidenceCitation[];
    }) => {
      const id = genId('note');
      const now = formatNow();
      const newNote: NoteDocument = {
        id,
        title: params.title.trim() || '未命名笔记',
        content: params.content,
        status: params.status,
        topicIds: params.topicIds,
        tags: params.tags || [],
        linkedSourceIds: params.linkedSourceIds || [],
        linkedTaskId: params.linkedTaskId,
        templateId: params.templateId,
        citations: params.citations,
        updatedAt: now,
        currentVersion: 1,
        versions: [
          {
            version: 1,
            content: params.content,
            summary: params.status === 'formal' ? '首次保存为正式笔记' : '创建笔记草稿',
            createdAt: now,
            kind: 'formal_save',
          },
        ],
      };
      setState((prev) => ({
        ...prev,
        notes: [newNote, ...prev.notes],
        recentActivities: [
          {
            id: `act-note-${id}`,
            kind: 'note' as const,
            targetId: id,
            title: newNote.title,
            locatorLabel:
              params.status === 'formal'
                ? '正式笔记 v1'
                : `笔记草稿${params.citations?.length ? ` · 含 ${params.citations.length} 处可核验引用` : ''}`,
            progressPercent: params.status === 'formal' ? 100 : 45,
            updatedAt: '刚刚',
          },
          ...prev.recentActivities.filter((a) => !(a.kind === 'note' && a.targetId === id)),
        ].slice(0, 8),
      }));
      return id;
    },
    []
  );

  const generateSupplementDraftFromComparison = useCallback(
    (relationId: string) => {
      const cur = stateRef.current;
      const rel = cur.relations.find((r) => r.id === relationId);
      if (!rel) return '';
      const src = cur.sources.find((s) => s.id === rel.fromSourceId);
      const targetNote =
        rel.targetType === 'note' ? cur.notes.find((n) => n.id === rel.targetId) : undefined;
      const targetSrc =
        rel.targetType === 'source' ? cur.sources.find((s) => s.id === rel.targetId) : undefined;

      const relKindLabel =
        rel.relationType === 'conflict'
          ? '分歧对照'
          : rel.relationType === 'overlap'
          ? '重叠校验'
          : '增量补充';

      const citations: EvidenceCitation[] = [
        {
          id: genId('ncit'),
          index: 1,
          sourceScope: 'personal_source',
          targetId: src?.id,
          title: src?.title || '当前阅读资料',
          locatorLabel: rel.sourceLocator || rel.evidence,
          quote: rel.sourceQuote || rel.reason,
        },
      ];
      if (targetNote) {
        citations.push({
          id: genId('ncit'),
          index: 2,
          sourceScope: 'personal_note',
          targetId: targetNote.id,
          title: `你的正式笔记《${targetNote.title}》`,
          locatorLabel: rel.targetLocator || `正式笔记 v${targetNote.currentVersion}`,
          quote: rel.targetQuote || targetNote.content.slice(0, 140),
        });
      } else if (targetSrc) {
        citations.push({
          id: genId('ncit'),
          index: 2,
          sourceScope: 'personal_source',
          targetId: targetSrc.id,
          title: targetSrc.title,
          locatorLabel: rel.targetLocator || '关联资料',
          quote: rel.targetQuote || targetSrc.preview?.overview.summary || targetSrc.title,
        });
      }

      const targetTitle = targetNote?.title || targetSrc?.title || '已有知识';
      const title = `【${relKindLabel}草稿】${src?.title.slice(0, 22) || '新资料'} ↔ ${targetTitle.slice(0, 18)}`;
      const content = `# ${title}

## 1. 差异与联结判断（原型模拟分析）
${rel.reason} [1][2]

## 2. 可核验原文对照
| 维度 | 新资料证据 | 已有笔记 / 资料立场 |
| :--- | :--- | :--- |
| 来源与定位 | ${src?.title.slice(0, 28) || '新资料'}（${rel.sourceLocator || '原文'}）[1] | ${targetTitle.slice(0, 28)}（${rel.targetLocator || '旧记录'}）[2] |
| 关键原句 | ${rel.sourceQuote || rel.evidence} [1] | ${rel.targetQuote || '见原笔记对应小节'} [2] |

## 3. 我的整合结论（待确认后保存为正式笔记）
- 保留旧笔记的既有框架，将上述新增依据或分歧边界补充进正式体系。
- 本草稿中的 [1] 与 [2] 均支持点击核验原句并直达原位置。`;

      const noteId = createNote({
        title,
        content,
        status: 'draft',
        topicIds: targetNote?.topicIds || src?.topicIds || src?.recommendedTopicIds || [],
        tags: ['#对比补充草稿'],
        linkedSourceIds: [src?.id, targetSrc?.id].filter(Boolean) as string[],
        citations,
      });

      setRoute({ view: 'notes', entityId: noteId });
      pushToast({
        kind: 'success',
        title: `已生成「${relKindLabel}」补充草稿`,
        description: '已保留 [1][2] 可点击原文核验，未直接修改你的旧正式笔记。',
      });
      return noteId;
    },
    [createNote, pushToast]
  );

  const updateNoteDraftBuffer = useCallback(
    (noteId: string, title: string, content: string, topicIds?: string[], tags?: string[]) => {
      const now = formatNow();
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => {
          if (n.id !== noteId) return n;
          // Item 02: Formal note auto-save writes ONLY to workingDraft; formal title/content stay untouched until explicit save!
          if (n.status === 'formal') {
            const isIdentical = title === n.title && content === n.content;
            const baseVersion =
              n.workingDraft?.baseVersion ??
              tabNoteBaseVersionsRef.current[noteId] ??
              n.currentVersion;
            return {
              ...n,
              topicIds: topicIds ?? n.topicIds,
              tags: tags ?? n.tags,
              workingDraft: isIdentical
                ? undefined
                : {
                    title,
                    content,
                    updatedAt: now,
                    baseVersion,
                  },
            };
          }
          // Draft note edits update draft directly
          return {
            ...n,
            title,
            content,
            topicIds: topicIds ?? n.topicIds,
            tags: tags ?? n.tags,
            updatedAt: now,
          };
        }),
      }));
    },
    []
  );

  const discardNoteWorkingDraft = useCallback(
    (noteId: string) => {
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === noteId ? { ...n, workingDraft: undefined, simulatedRemoteConflict: undefined } : n
        ),
      }));
      pushToast({
        kind: 'info',
        title: '已放弃未保存工作副本',
        description: '编辑器已恢复为当前正式笔记内容。',
      });
    },
    [pushToast]
  );

  const saveFormalNote = useCallback(
    (noteId: string, summary: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      if (!target) return { conflict: false };

      const effectiveTitle =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.title
          : target.title;
      const effectiveContent =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.content
          : target.content;
      const baseVer =
        target.workingDraft?.baseVersion ??
        tabNoteBaseVersionsRef.current[noteId] ??
        target.currentVersion;

      // Item 01: Check real cross-tab latest version in localStorage before saving!
      const disk = readDiskState();
      const diskNote = disk?.notes?.find((n) => n.id === noteId);
      const hasDiskConflict = Boolean(
        diskNote &&
          (diskNote.currentVersion > baseVer ||
            (diskNote.status === 'formal' &&
              target.status === 'draft' &&
              diskNote.versions.length > target.versions.length))
      );

      if (target.simulatedRemoteConflict || hasDiskConflict) {
        if (hasDiskConflict && diskNote && !target.simulatedRemoteConflict) {
          setState((prev) => ({
            ...prev,
            notes: prev.notes.map((n) =>
              n.id !== noteId
                ? n
                : {
                    ...n,
                    simulatedRemoteConflict: {
                      baseVersion: baseVer,
                      remoteVersion: diskNote.currentVersion,
                      remoteContent: diskNote.content,
                      remoteUpdatedAt: diskNote.updatedAt,
                      remoteSourceLabel: '另一标签页已保存的最新版本',
                    },
                  }
            ),
          }));
        }
        pushToast({
          kind: 'warning',
          title: '检测到并发编辑冲突，已阻止静默覆盖',
          description: '另一标签页已保存更新版本，两份内容均已保留，请在冲突对比视图中选择合并或保留方式。',
        });
        return { conflict: true };
      }

      const now = formatNow();
      const nextVer = target.currentVersion + 1;
      tabNoteBaseVersionsRef.current[noteId] = nextVer;

      setState((prev) => {
        const updatedNotes = prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                title: effectiveTitle,
                content: effectiveContent,
                status: 'formal' as const,
                workingDraft: undefined,
                simulatedRemoteConflict: undefined,
                updatedAt: now,
                currentVersion: nextVer,
                versions: [
                  ...n.versions,
                  {
                    version: nextVer,
                    content: effectiveContent,
                    summary: summary.trim() || `正式保存版本 v${nextVer}`,
                    createdAt: now,
                    kind: 'formal_save' as const,
                  },
                ],
              }
        );

        // Sync export list ONLY on explicit formal save!
        const existsInExport = prev.exportConfig.items.some((i) => i.refId === noteId);
        const topicPath =
          target.topicIds.length > 0
            ? getTopicPathLabel(target.topicIds[0], prev.topics).replace(/\s*\/\s*/g, '/')
            : '未分类笔记';
        const nextExportItems = existsInExport
          ? prev.exportConfig.items.map((i) =>
              i.refId === noteId
                ? {
                    ...i,
                    title: effectiveTitle,
                    isDraft: false,
                    localContent: effectiveContent,
                    targetPath: i.customPath || `${prev.exportConfig.rootDir}/${topicPath}/${effectiveTitle}.md`,
                  }
                : i
            )
          : [
              ...prev.exportConfig.items,
              {
                id: genId('exp'),
                itemType: 'note' as const,
                refId: noteId,
                title: effectiveTitle,
                isDraft: false,
                selected: true,
                topicPath,
                targetPath: `${prev.exportConfig.rootDir}/${topicPath}/${effectiveTitle}.md`,
                localContent: effectiveContent,
              },
            ];

        // Keep Home recentActivities version consistent immediately!
        const nextActivities = syncNoteActivitiesWithNotes(
          [
            {
              id: `act-note-${noteId}`,
              kind: 'note' as const,
              targetId: noteId,
              title: effectiveTitle,
              locatorLabel: `正式笔记 v${nextVer}`,
              progressPercent: 100,
              updatedAt: '刚刚',
            },
            ...prev.recentActivities.filter((a) => !(a.kind === 'note' && a.targetId === noteId)),
          ].slice(0, 8),
          updatedNotes
        );

        return {
          ...prev,
          notes: updatedNotes,
          recentActivities: nextActivities,
          exportConfig: {
            ...prev.exportConfig,
            items: nextExportItems,
          },
        };
      });

      pushToast({
        kind: 'success',
        title: `已保存为正式笔记（v${nextVer}）`,
        description: '版本历史已记录，并同步更新至正式检索、研究与导出清单。',
      });
      return { conflict: false };
    },
    [pushToast]
  );

  const requestAiNoteEdit = useCallback(
    (noteId: string, prompt: string) => {
      const curState = stateRef.current;
      const target = curState.notes.find((n) => n.id === noteId);
      if (!target) return;

      const baseContent =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.content
          : target.content;
      const baseTitle =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.title
          : target.title;

      const linkedSources = curState.sources.filter(
        (s) => !s.deletedAt && target.linkedSourceIds.includes(s.id)
      );
      const topicSources = target.topicIds.flatMap((tid) =>
        getTopicMemberSources(curState.sources, curState.topics, tid, true)
      );
      const domainSources = Array.from(
        new Map([...linkedSources, ...topicSources].map((s) => [s.id, s])).values()
      );

      const signalText = `${baseTitle} ${baseContent} ${target.topicIds.join(' ')} ${domainSources
        .map((s) => s.title)
        .join(' ')}`.toLowerCase();

      const isTechOrSystemNote =
        target.topicIds.some((id) => id === 'topic-tech' || id === 'topic-product') ||
        /(知识库|agent|rag|checkpoint|工作流|锚点|溯源|防幻觉|obsidian)/.test(signalText);

      const isMedicalHfNote =
        !isTechOrSystemNote &&
        (target.topicIds.some((id) => id === 'topic-hf' || id === 'topic-cardio' || id === 'topic-med') ||
          /(心衰|hfref|hfpef|sglt2|arni|esc|aha|低血压)/.test(signalText));

      let addition = '';
      let summary = '';

      if (isTechOrSystemNote) {
        const srcA = domainSources[0]?.title.slice(0, 26) || '课程《构建可溯源的个人知识 Agent》';
        const srcB = domainSources[1]?.title.slice(0, 26) || '2026 个人 AI 知识工作流调研';
        addition = baseContent.includes('工程落地与可控性边界核查')
          ? `\n\n### 补充工程核查点（根据指令：${prompt.slice(0, 28) || '增量补充'}）\n- 明确区分「工作副本自动保存」与「正式版确认入库」，确保未确认改动不污染检索与导出。\n- 单篇伴读与专题研究严格遵守显式范围锁定，防止无关领域文档串入引用。`
          : `\n\n## 工程落地与可控性边界核查（AI 建议新增）\n\n| 核心维度 | 设计准则 | 关联资料依据 |\n| :--- | :--- | :--- |\n| 锚点与引用 | 选段瞬间冻结不可变定位快照，草稿与正式笔记均保留点击核验 | ${srcA} |\n| 草稿与正式隔离 | 正式笔记编辑默认写入工作副本，经 Diff/保存确认后才入正式版 | ${srcB} |\n| 长任务与范围 | 拆分可恢复 checkpoints，默认锁定当前范围，扩大需显式选择 | Anthropic Checkpoints / 工作流实践 |\n\n> 提示：以上增量章节结合了本笔记所属专题与关联资料，保留了你原有的全部正文，请核对 Diff 后决定是否应用。`;
        summary = '结合技术/知识库关联资料，建议增量补充「工程落地与可控性边界核查」小节（未修改原文）';
      } else if (isMedicalHfNote) {
        addition = baseContent.includes('高龄（≥75 岁）低血压亚组')
          ? `\n\n### 补充审阅要点（根据指令：${prompt.slice(0, 28) || '补充审阅'}）\n- 建议在查房汇报中明确区分「RCT 意向性人群」与「基层随访条件受限的高龄队列」。`
          : `\n\n## 4. 高龄（≥75 岁）低血压亚组启动顺序最新证据（AI 建议新增）\n\n| 指南 / 队列 | 推荐策略 | 关键数据与出处 |\n| :--- | :--- | :--- |\n| 2026 ESC 更新 | 优先 SGLT2i + 小剂量 MRA，2 周后再加 ARNI | 老年队列同步起始低血压停药率 27.4% [ESC p.3] |\n| 2025 AHA/ACC | 无症状 SBP 90–100 mmHg 尝试极小剂量并行 | PROVE-HF 6 个月 LVEF +5.2% [AHA p.1] |\n| China-HF-Senior | 东亚低体重高龄人群 SGLT2i 优先耐受更佳 | 90 天停药率 9.8% vs 21.6%（非随机观察队列）[China-HF] |\n\n> 提示：以上新增章节保留了你原有的第 1–3 节内容，请核对 Diff 后决定是否应用。`;
        summary = '基于心衰专题文献与你的表格偏好，建议增量补充「高龄亚组对比小节」（未修改原文）';
      } else {
        const refNames = domainSources.slice(0, 2).map((s) => `《${s.title.slice(0, 22)}》`).join('、');
        addition = `\n\n## 增量梳理与待核验要点（AI 建议新增）\n\n- **改写目标**：${prompt.trim() || `围绕《${baseTitle}》补充结构化要点`}\n- **当前关联依据**：${refNames || '基于当前笔记自身内容整理（未混入无关专题资料）'}\n- **下一步核查建议**：请补充本主题的一手原文出处或案例数据，核对无误后再确认保存为正式版本。\n\n> 提示：以上建议保留了你的原文不变，请审阅 Diff 后决定是否应用。`;
        summary = `围绕《${baseTitle.slice(0, 18)}》生成增量结构化建议（未混入无关专题，未修改原文）`;
      }

      const proposedContent = baseContent + addition;

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                pendingAiEdit: {
                  id: genId('aiedit'),
                  prompt,
                  summary,
                  proposedContent,
                  createdAt: formatNow(),
                },
              }
        ),
      }));

      pushToast({
        kind: 'info',
        title: 'AI 改写建议已生成，等待你的 Diff 确认',
        description: '未经你明确同意，正式笔记原文不会被修改。',
      });
    },
    [pushToast]
  );

  const acceptAiNoteEdit = useCallback(
    (noteId: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      if (!target || !target.pendingAiEdit) return;
      const now = formatNow();
      const nextVer = target.currentVersion + 1;
      const proposed = target.pendingAiEdit.proposedContent;
      const effectiveTitle =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.title
          : target.title;
      const summary = `确认应用 AI 修改：${target.pendingAiEdit.summary}`;
      tabNoteBaseVersionsRef.current[noteId] = nextVer;

      setState((prev) => {
        const updatedNotes = prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                title: effectiveTitle,
                content: proposed,
                workingDraft: undefined,
                pendingAiEdit: undefined,
                updatedAt: now,
                currentVersion: nextVer,
                versions: [
                  ...n.versions,
                  {
                    version: nextVer,
                    content: proposed,
                    summary,
                    createdAt: now,
                    kind: 'ai_diff_confirmed' as const,
                  },
                ],
              }
        );
        return {
          ...prev,
          notes: updatedNotes,
          recentActivities: syncNoteActivitiesWithNotes(prev.recentActivities, updatedNotes),
          exportConfig: {
            ...prev.exportConfig,
            items: prev.exportConfig.items.map((i) =>
              i.refId === noteId ? { ...i, title: effectiveTitle, localContent: proposed } : i
            ),
          },
        };
      });

      pushToast({
        kind: 'success',
        title: `已应用 AI 修改并生成版本 v${nextVer}`,
        description: '可随时在版本历史中查看差异或还原旧版本。',
      });
    },
    [pushToast]
  );

  const rejectAiNoteEdit = useCallback(
    (noteId: string) => {
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? { ...n, pendingAiEdit: undefined } : n)),
      }));
      pushToast({ kind: 'info', title: '已放弃 AI 建议，保留原文不变' });
    },
    [pushToast]
  );

  const restoreNoteVersion = useCallback(
    (noteId: string, versionNumber: number) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      if (!target) return;
      const ver = target.versions.find((v) => v.version === versionNumber);
      if (!ver) return;
      const now = formatNow();
      const nextVer = target.currentVersion + 1;
      tabNoteBaseVersionsRef.current[noteId] = nextVer;

      setState((prev) => {
        const updatedNotes = prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                content: ver.content,
                workingDraft: undefined,
                updatedAt: now,
                currentVersion: nextVer,
                versions: [
                  ...n.versions,
                  {
                    version: nextVer,
                    content: ver.content,
                    summary: `从历史版本 v${versionNumber} 还原（保留全部中间历史）`,
                    createdAt: now,
                    kind: 'restored' as const,
                  },
                ],
              }
        );
        return {
          ...prev,
          notes: updatedNotes,
          recentActivities: syncNoteActivitiesWithNotes(prev.recentActivities, updatedNotes),
          exportConfig: {
            ...prev.exportConfig,
            items: prev.exportConfig.items.map((i) =>
              i.refId === noteId ? { ...i, localContent: ver.content } : i
            ),
          },
        };
      });

      pushToast({
        kind: 'success',
        title: `已还原至 v${versionNumber} 内容并生成新版本 v${nextVer}`,
        description: '后续历史版本均完整保留，未被抹掉。',
      });
    },
    [pushToast]
  );

  const triggerSimulatedNoteConflict = useCallback(
    (noteId: string) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      if (!target) return;
      const remoteContent =
        target.content +
        `\n\n## [另一标签页于 ${formatNow()} 保存的新增内容]\n- 补充查房病例：78 岁女性患者，eGFR 28 mL/min，启动达格列净两周后复查 eGFR 25（降幅 10.7%），按 ESC 第 5 页标准继续维持用药。`;

      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                simulatedRemoteConflict: {
                  baseVersion: n.currentVersion,
                  remoteVersion: n.currentVersion + 1,
                  remoteContent,
                  remoteUpdatedAt: formatNow(),
                  remoteSourceLabel: '另一浏览器标签页（模拟并发编辑）',
                },
              }
        ),
      }));

      pushToast({
        kind: 'warning',
        title: '已模拟并发编辑状态',
        description: '现在点击「保存为正式笔记」，即可验收“不静默覆盖、保留双版本合并”保护流程。',
      });
    },
    [pushToast]
  );

  const resolveNoteConflict = useCallback(
    (
      noteId: string,
      strategy: 'keep_mine' | 'keep_remote' | 'merge_both' | 'save_mine_as_new'
    ) => {
      const target = stateRef.current.notes.find((n) => n.id === noteId);
      if (!target || !target.simulatedRemoteConflict) return;
      const conflict = target.simulatedRemoteConflict;
      const now = formatNow();
      const myTitle =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.title
          : target.title;
      const myContent =
        target.status === 'formal' && target.workingDraft
          ? target.workingDraft.content
          : target.content;
      const nextVer = conflict.remoteVersion + 1;

      if (strategy === 'save_mine_as_new') {
        const copyId = genId('note');
        tabNoteBaseVersionsRef.current[noteId] = conflict.remoteVersion;
        tabNoteBaseVersionsRef.current[copyId] = 1;
        setState((prev) => {
          const updatedNotes: NoteDocument[] = [
            {
              ...target,
              id: copyId,
              title: `${myTitle}（我的冲突副本）`,
              content: myContent,
              status: 'draft',
              workingDraft: undefined,
              simulatedRemoteConflict: undefined,
              updatedAt: now,
              currentVersion: 1,
              versions: [
                {
                  version: 1,
                  content: myContent,
                  summary: '从并发冲突另存为独立副本',
                  createdAt: now,
                  kind: 'formal_save',
                },
              ],
            },
            ...prev.notes.map((n) =>
              n.id !== noteId
                ? n
                : {
                    ...n,
                    content: conflict.remoteContent,
                    currentVersion: conflict.remoteVersion,
                    workingDraft: undefined,
                    simulatedRemoteConflict: undefined,
                    updatedAt: conflict.remoteUpdatedAt || now,
                  }
            ),
          ];
          return {
            ...prev,
            notes: updatedNotes,
            recentActivities: syncNoteActivitiesWithNotes(prev.recentActivities, updatedNotes),
          };
        });
        pushToast({
          kind: 'success',
          title: '双方内容已完整保留',
          description: '你的修改已另存为独立草稿副本，原笔记恢复为最新远端版本。',
        });
        return;
      }

      const remotePart = conflict.remoteContent.includes('## [另一标签页')
        ? conflict.remoteContent.slice(conflict.remoteContent.indexOf('## [另一标签页'))
        : `## [另一标签页最新保存版本 v${conflict.remoteVersion}]\n\n${conflict.remoteContent}`;

      const finalContent =
        strategy === 'keep_mine'
          ? myContent
          : strategy === 'keep_remote'
          ? conflict.remoteContent
          : `${myContent}\n\n---\n\n${remotePart}`;

      tabNoteBaseVersionsRef.current[noteId] = nextVer;

      setState((prev) => {
        const updatedNotes = prev.notes.map((n) =>
          n.id !== noteId
            ? n
            : {
                ...n,
                title: strategy === 'keep_remote' ? n.title : myTitle,
                content: finalContent,
                status: 'formal' as const,
                workingDraft: undefined,
                simulatedRemoteConflict: undefined,
                updatedAt: now,
                currentVersion: nextVer,
                versions: [
                  ...n.versions,
                  {
                    version: nextVer,
                    content: finalContent,
                    summary:
                      strategy === 'merge_both'
                        ? '并发冲突合并双方内容并保存'
                        : strategy === 'keep_mine'
                        ? '并发冲突后确认采用当前编辑版本'
                        : '并发冲突后采用远端最新版本',
                    createdAt: now,
                    kind: 'formal_save' as const,
                  },
                ],
              }
        );
        return {
          ...prev,
          notes: updatedNotes,
          recentActivities: syncNoteActivitiesWithNotes(prev.recentActivities, updatedNotes),
          exportConfig: {
            ...prev.exportConfig,
            items: prev.exportConfig.items.map((i) =>
              i.refId === noteId
                ? {
                    ...i,
                    title: strategy === 'keep_remote' ? i.title : myTitle,
                    isDraft: false,
                    localContent: finalContent,
                  }
                : i
            ),
          },
        };
      });

      pushToast({
        kind: 'success',
        title: `冲突已安全处理并生成版本 v${nextVer}`,
      });
    },
    [pushToast]
  );

  const addCustomTemplate = useCallback(
    (tpl: Omit<NoteTemplate, 'id' | 'isCustom'>) => {
      setState((prev) => ({
        ...prev,
        templates: [...prev.templates, { ...tpl, id: genId('tpl'), isCustom: true }],
      }));
      pushToast({ kind: 'success', title: `已保存自定义模板「${tpl.name}」` });
    },
    [pushToast]
  );

  const addCustomQuickPrompt = useCallback(
    (qp: Omit<QuickPrompt, 'id' | 'isCustom'>) => {
      setState((prev) => ({
        ...prev,
        quickPrompts: [...prev.quickPrompts, { ...qp, id: genId('qp'), isCustom: true }],
      }));
      pushToast({ kind: 'success', title: `已保存快捷指令「${qp.name}」` });
    },
    [pushToast]
  );

  // Agent & Research Tasks
  const openContextAgent = useCallback(
    (params: {
      contextType: 'source' | 'topic' | 'global';
      contextId?: string;
      anchor?: AnchorLocator | null;
      prefillPrompt?: string;
    }) => {
      let targetConvId: string;
      const existing = stateRef.current.conversations.find(
        (c) => c.contextType === params.contextType && c.contextId === params.contextId
      );
      if (existing) {
        targetConvId = existing.id;
        setActiveConversationId(existing.id);
      } else {
        targetConvId = genId('conv');
        let title = '全局知识助手对话';
        if (params.contextType === 'source' && params.contextId) {
          const src = stateRef.current.sources.find((s) => s.id === params.contextId);
          title = `资料对话 · ${src?.title.slice(0, 22) || '当前资料'}`;
        } else if (params.contextType === 'topic' && params.contextId) {
          const tp = stateRef.current.topics.find((t) => t.id === params.contextId);
          title = `专题对话 · ${tp?.name || '当前专题'}`;
        }
        const scope: AgentScope =
          params.contextType === 'source'
            ? 'source'
            : params.contextType === 'topic'
            ? 'topic'
            : 'hybrid';

        setState((prev) => ({
          ...prev,
          conversations: [
            {
              id: targetConvId,
              title,
              contextType: params.contextType,
              contextId: params.contextId,
              selectedSourceIds:
                params.contextType === 'source' && params.contextId
                  ? [params.contextId]
                  : undefined,
              scope,
              modelTier: prev.settings.defaultModelTier,
              messages: [],
              updatedAt: formatNow(),
            },
            ...prev.conversations,
          ],
        }));
        setActiveConversationId(targetConvId);
      }
      if (params.anchor !== undefined) {
        setConversationAnchor(targetConvId, params.anchor);
      }
      if (params.prefillPrompt !== undefined) {
        setConversationDraft(targetConvId, params.prefillPrompt);
      }

      // Unified Contextual AI Rail: views with a right rail switch to their AI tab instead of spawning a 4th column!
      const curView = routeRef.current.view;
      if (
        curView === 'reader' ||
        curView === 'notes' ||
        curView === 'topic' ||
        curView === 'task_detail'
      ) {
        setAgentDrawerOpen(false);
        requestContextRail(curView, 'ai');
      } else if (curView !== 'chat') {
        setAgentDrawerOpen(true);
      }
    },
    [requestContextRail, setConversationDraft, setConversationAnchor]
  );

  const createConversation = useCallback(
    (params: {
      title?: string;
      contextType: 'source' | 'topic' | 'global';
      contextId?: string;
      selectedSourceIds?: string[];
      scope?: AgentScope;
      initialMessage?: { text: string; anchor?: AnchorLocator | null };
    }) => {
      const id = genId('conv');
      const now = formatNow();

      setState((prev) => {
        let defaultTitle = '新对话';
        if (params.contextType === 'topic' && params.contextId) {
          const tp = prev.topics.find((t) => t.id === params.contextId);
          defaultTitle = `${tp?.name || '专题'} · 新探讨`;
        } else if (params.contextType === 'source' && params.contextId) {
          const src = prev.sources.find((s) => s.id === params.contextId);
          defaultTitle = `${src?.title.slice(0, 20) || '资料'} · 伴读`;
        }
        const scope: AgentScope =
          params.scope ||
          (params.contextType === 'source'
            ? 'source'
            : params.contextType === 'topic'
            ? 'topic'
            : 'hybrid');

        const newConv = {
          id,
          title: params.title?.trim() || defaultTitle,
          contextType: params.contextType,
          contextId: params.contextId,
          selectedSourceIds:
            params.selectedSourceIds ||
            (params.contextType === 'source' && params.contextId ? [params.contextId] : undefined),
          scope,
          modelTier: prev.settings.defaultModelTier,
          messages: [] as KnowviaState['conversations'][number]['messages'],
          updatedAt: now,
        };

        if (params.initialMessage && params.initialMessage.text.trim()) {
          const clean = params.initialMessage.text.trim();
          const anchor = params.initialMessage.anchor || null;
          const userMsg = {
            id: genId('msg'),
            role: 'user' as const,
            content: clean,
            createdAt: now,
            attachedAnchor: anchor || undefined,
          };
          const assistantMsg = buildScopedAssistantMessage(prev, newConv, clean, anchor, now);
          newConv.messages = [userMsg, assistantMsg];
        }

        return {
          ...prev,
          conversations: [newConv, ...prev.conversations],
        };
      });

      setActiveConversationId(id);
      if (params.initialMessage?.anchor) {
        setConversationAnchor(id, null);
      }
      return id;
    },
    [setConversationAnchor]
  );

  const togglePinConversation = useCallback((convId: string) => {
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === convId ? { ...c, pinned: !c.pinned } : c
      ),
    }));
  }, []);

  const renameConversation = useCallback((convId: string, title: string) => {
    if (!title.trim()) return;
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === convId ? { ...c, title: title.trim() } : c
      ),
    }));
  }, []);

  const deleteConversation = useCallback((convId: string) => {
    setState((prev) => {
      const remaining = prev.conversations.filter((c) => c.id !== convId);
      return { ...prev, conversations: remaining };
    });
    setActiveConversationId((prev) => (prev === convId ? null : prev));
  }, []);

  const saveChatReplyAsDraftNote = useCallback(
    (convId: string, msgId: string) => {
      const conv = stateRef.current.conversations.find((c) => c.id === convId);
      const msg = conv?.messages.find((m) => m.id === msgId);
      if (!conv || !msg) return '';
      const noteId = createNote({
        title: `${conv.title}（对话摘录草稿）`,
        content: `# ${conv.title}\n\n${msg.content}`,
        status: 'draft',
        topicIds: conv.contextType === 'topic' && conv.contextId ? [conv.contextId] : [],
        tags: ['#对话草稿'],
      });
      pushToast({
        kind: 'success',
        title: '已转存为笔记草稿',
        description: '可在笔记库编辑并确认保存为正式笔记。',
        actionLabel: '打开编辑',
        onAction: () => setRoute({ view: 'notes', entityId: noteId }),
      });
      return noteId;
    },
    [createNote, pushToast]
  );

  const updateConversationConfig = useCallback(
    (
      convId: string,
      patch: { scope?: AgentScope; modelTier?: ModelTier; selectedSourceIds?: string[] }
    ) => {
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) => (c.id === convId ? { ...c, ...patch } : c)),
      }));
    },
    []
  );

  const sendAgentMessage = useCallback(
    (convId: string, text: string, anchor?: AnchorLocator | null) => {
      const clean = text.trim();
      if (!clean) return;
      const now = formatNow();

      setState((prev) => {
        const conv = prev.conversations.find((c) => c.id === convId);
        if (!conv) return prev;

        const userMsg = {
          id: genId('msg'),
          role: 'user' as const,
          content: clean,
          createdAt: now,
          attachedAnchor: anchor || undefined,
        };

        const assistantMsg = buildScopedAssistantMessage(prev, conv, clean, anchor || null, now);

        return {
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  updatedAt: now,
                  messages: [...c.messages, userMsg, assistantMsg],
                }
          ),
        };
      });

      setConversationDraft(convId, '');
      setConversationAnchor(convId, null);
    },
    [setConversationDraft, setConversationAnchor]
  );

  const createResearchTask = useCallback(
    (params: {
      title: string;
      prompt: string;
      topicId?: string;
      sourceId?: string;
      selectedSourceIds?: string[];
      anchor?: AnchorLocator | null;
      conversationId?: string;
      scope: AgentScope;
      modelTier: ModelTier;
      startImmediately?: boolean;
    }) => {
      const id = genId('task');
      const now = formatNow();

      setState((prev) => {
        const newTask = buildScopedResearchDraft(prev, {
          taskId: id,
          title: params.title,
          prompt: params.prompt,
          scope: params.scope,
          topicId: params.topicId,
          sourceId: params.sourceId,
          selectedSourceIds: params.selectedSourceIds,
          anchor: params.anchor,
          modelTier: params.modelTier,
          conversationId: params.conversationId,
          startImmediately: params.startImmediately,
          now,
        });

        const nextConvs = params.conversationId
          ? prev.conversations.map((c) =>
              c.id !== params.conversationId
                ? c
                : {
                    ...c,
                    updatedAt: now,
                    messages: [
                      ...c.messages,
                      {
                        id: genId('msg'),
                        role: 'user' as const,
                        content: params.prompt,
                        createdAt: now,
                        attachedAnchor: params.anchor || undefined,
                      },
                      {
                        id: genId('msg'),
                        role: 'assistant' as const,
                        content: params.startImmediately
                          ? `已立即启动研究任务《${newTask.title}》（范围已延续，未擅自扩大），正在后台运行中。你可以点击下方卡片进入研究工作台实时查看步骤或追加补充指令。`
                          : `已为你规划多步研究任务《${newTask.title}》（已保留当前来源范围与选段），目前停留在「待确认研究计划」阶段。如需扩大检索范围，可在计划页显式选择。`,
                        createdAt: now,
                        linkedTaskId: id,
                        modelLabel: newTask.modelUsed,
                      },
                    ],
                  }
            )
          : prev.conversations;

        return {
          ...prev,
          tasks: [newTask, ...prev.tasks],
          conversations: nextConvs,
        };
      });

      if (params.conversationId) {
        setConversationDraft(params.conversationId, '');
        setConversationAnchor(params.conversationId, null);
      }
      setRoute({ view: 'task_detail', entityId: id });
      return id;
    },
    [setConversationDraft, setConversationAnchor]
  );

  const updateTaskPlan = useCallback(
    (
      taskId: string,
      planSteps: ResearchTask['planSteps'],
      scope?: AgentScope,
      modelTier?: ModelTier
    ) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextScope = scope ?? t.scope;
          const scopeChanged = scope !== undefined && scope !== t.scope;
          if (!scopeChanged) {
            return {
              ...t,
              planSteps,
              scope: nextScope,
              modelTier: modelTier ?? t.modelTier,
            };
          }
          const resolved = resolveScopedMatches(prev, {
            scope: nextScope,
            contextType: t.sourceId ? 'source' : t.topicId ? 'topic' : 'global',
            contextId: nextScope === 'source' ? t.sourceId : t.topicId,
            sourceId: t.sourceId,
            topicId: t.topicId,
            selectedSourceIds: t.selectedSourceIds,
            anchor: t.attachedAnchor,
            query: `${t.title} ${t.prompt}`,
          });
          return {
            ...t,
            planSteps,
            scope: nextScope,
            modelTier: modelTier ?? t.modelTier,
            citations: resolved.citations,
            usedNoteIds: resolved.matchedNotes.map((n) => n.id),
          };
        }),
      }));
    },
    []
  );

  const buildCompletedReportBlocks = (task: ResearchTask, stateSnap: KnowviaState) =>
    buildScopedCompletedReportBlocks(task, stateSnap);

  const advanceRunningTaskStep = useCallback(
    (taskId: string) => {
      let justCompletedTitle: string | null = null;
      setState((prev) => {
        const nextTasks = prev.tasks.map((t) => {
          if (t.id !== taskId || t.status !== 'running') return t;
          const runningIdx = t.steps.findIndex((s) => s.status === 'running');
          if (runningIdx === -1) return t;

          const pendingDirectives = t.directives.filter((d) => d.status === 'received');
          const nextIdx = runningIdx + 1;
          const hasNext = nextIdx < t.steps.length;

          const updatedDirectives = t.directives.map((d) =>
            d.status === 'received' && hasNext
              ? {
                  ...d,
                  status: 'applied' as const,
                  appliedAtStepIndex: nextIdx + 1,
                  appliedNote: `已在安全节点生效：复用前 ${runningIdx + 1} 步已完成产物，增量应用于步骤 ${nextIdx + 1}。`,
                }
              : d
          );

          const updatedSteps = t.steps.map((s, idx) => {
            if (idx < runningIdx && pendingDirectives.length > 0 && hasNext) {
              return { ...s, status: 'reused' as const };
            }
            if (idx === runningIdx) {
              return {
                ...s,
                status: 'completed' as const,
                durationSec: s.durationSec ?? 6,
                evidenceCards:
                  s.evidenceCards && s.evidenceCards.length > 0
                    ? s.evidenceCards
                    : [
                        {
                          title: `步骤 ${s.index} 已锁定有效中间产物`,
                          snippet: '证据锚点校验通过，可供后续步骤直接引用与复用。',
                          sourceBadge: '中间产物',
                        },
                      ],
              };
            }
            if (idx === nextIdx) {
              return {
                ...s,
                status: 'running' as const,
                appliedDirectiveIds:
                  pendingDirectives.length > 0
                    ? [...(s.appliedDirectiveIds || []), ...pendingDirectives.map((d) => d.id)]
                    : s.appliedDirectiveIds,
              };
            }
            return s;
          });

          if (!hasNext) {
            justCompletedTitle = t.title;
            const finalizedTask: ResearchTask = {
              ...t,
              status: 'completed',
              updatedAt: formatNow(),
              steps: updatedSteps,
              directives: updatedDirectives.map((d) =>
                d.status === 'received'
                  ? { ...d, status: 'applied', appliedAtStepIndex: t.steps.length }
                  : d
              ),
              reportTitle: t.reportTitle.replace('（生成中）', '（草稿）'),
            };
            finalizedTask.reportBlocks =
              t.reportBlocks.length >= 4 ? t.reportBlocks : buildCompletedReportBlocks(finalizedTask, prev);
            return finalizedTask;
          }

          return {
            ...t,
            updatedAt: formatNow(),
            steps: updatedSteps,
            directives: updatedDirectives,
          };
        });

        const nextNotifs = justCompletedTitle
          ? [
              {
                id: genId('notif'),
                kind: 'task_completed' as const,
                title: `研究任务已完成：${justCompletedTitle}`,
                body: '报告草稿与溯源引用已就绪，点击进入研究工作台审阅并决定是否保存为正式笔记。',
                createdAt: '刚刚',
                read: false,
                targetRoute: { view: 'task_detail' as const, entityId: taskId },
              },
              ...prev.notifications,
            ]
          : prev.notifications;

        return {
          ...prev,
          tasks: nextTasks,
          notifications: nextNotifs,
        };
      });

      if (justCompletedTitle) {
        pushToast({
          kind: 'success',
          title: '研究任务已完成，报告草稿已就绪',
          description: `《${justCompletedTitle}》等待你审阅出处并确认保存。`,
          actionLabel: '查看报告',
          onAction: () => setRoute({ view: 'task_detail', entityId: taskId }),
        });
      }
    },
    [pushToast]
  );

  const startResearchTask = useCallback(
    (taskId: string) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target) return false;
      const activePlan = target.planSteps.filter((p) => p.included);
      // Item 05: Underlying store rejects empty plan!
      if (activePlan.length === 0) {
        pushToast({
          kind: 'warning',
          title: '无法启动空研究计划',
          description: '请至少保留 1 个研究步骤后再启动执行。',
        });
        return false;
      }

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const includedSteps = t.planSteps.filter((p) => p.included);
          if (includedSteps.length === 0) return t;
          const steps = includedSteps.map((ps, idx) => ({
            id: genId('st'),
            index: idx + 1,
            title: ps.title,
            description: ps.description,
            status: (idx === 0 ? 'running' : 'pending') as ResearchTask['steps'][number]['status'],
            toolName:
              idx === 0
                ? 'search_personal_library'
                : idx === 1
                ? 'extract_anchored_evidence'
                : idx === 2
                ? 'cross_check_conflicts'
                : 'draft_structured_report',
          }));
          return {
            ...t,
            status: 'running',
            updatedAt: formatNow(),
            steps,
          };
        }),
      }));
      pushToast({
        kind: 'info',
        title: '研究任务已在后台启动',
        description: '你可以切换去阅读其他资料，或在时间线底部随时发送补充指令。',
      });
      return true;
    },
    [pushToast]
  );

  const addTaskDirective = useCallback(
    (taskId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const dirId = genId('dir');
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id !== taskId
            ? t
            : {
                ...t,
                directives: [
                  ...t.directives,
                  {
                    id: dirId,
                    text: clean,
                    createdAt: formatNow(),
                    status: 'received',
                  },
                ],
              }
        ),
      }));
      pushToast({
        kind: 'info',
        title: '补充指令已收到（尚未应用）',
        description: '将在当前步骤完成后的安全节点自动应用，并尽量复用已有步骤产物。',
      });
    },
    [pushToast]
  );

  const resumeFailedTask = useCallback(
    (taskId: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            status: 'running',
            updatedAt: formatNow(),
            steps: t.steps.map((s) =>
              s.status === 'completed'
                ? { ...s, status: 'reused' }
                : s.status === 'failed'
                ? {
                    ...s,
                    status: 'running',
                    description: '已从断点恢复执行（步骤 1 产物已复用，未从头重跑）…',
                  }
                : s
            ),
          };
        }),
      }));
      pushToast({
        kind: 'success',
        title: '已从断点恢复任务执行',
        description: '步骤 1 的有效产物已自动复用，仅续跑受阻步骤。',
      });
    },
    [pushToast]
  );

  const triggerTaskModelNotice = useCallback(
    (taskId: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id !== taskId
            ? t
            : {
                ...t,
                modelUsed: 'Knowvia 备选模型 · 均衡研究档（已显式切换）',
                modelNotice: '原主推理通道响应超时，已切换至能力相近的备选研究模型；本切换对用户完全透明，绝不静默降级。',
              }
        ),
      }));
      pushToast({
        kind: 'warning',
        title: '模型切换透明提示已触发',
        description: '任务页顶部已清晰展示模型切换说明。',
      });
    },
    [pushToast]
  );

  const adoptTaskToDraftNote = useCallback(
    (taskId: string) => {
      const task = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!task) return '';
      if (task.draftNoteId && stateRef.current.notes.some((n) => n.id === task.draftNoteId)) {
        setRoute({ view: 'notes', entityId: task.draftNoteId });
        return task.draftNoteId;
      }
      const md = reportBlocksToMarkdown(task.reportTitle, task.reportBlocks, task.citations);
      const noteId = createNote({
        title: task.reportTitle.replace('（草稿）', '') + '（草稿）',
        content: md,
        status: 'draft',
        topicIds: task.topicId ? [task.topicId] : [],
        tags: ['#研究报告草稿'],
        linkedSourceIds: task.citations
          .filter((c) => c.sourceScope === 'personal_source' && c.targetId)
          .map((c) => c.targetId!),
        linkedTaskId: task.id,
        citations: [...task.citations],
      });
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, draftNoteId: noteId } : t)),
      }));
      setRoute({ view: 'notes', entityId: noteId });
      pushToast({
        kind: 'info',
        title: '已采纳到笔记草稿（保留全部可核验引用）',
        description: '草稿中的 [1]–[4] 编号均可点击核验原句并返回原笔记或原文；确认后再保存为正式笔记。',
      });
      return noteId;
    },
    [createNote, pushToast]
  );

  const acceptHabitSuggestion = useCallback(
    (id: string) => {
      setState((prev) => {
        const sug = prev.pendingHabitSuggestions.find((s) => s.id === id);
        if (!sug) return prev;
        const newMemory: MemoryItem = {
          id: genId('mem'),
          category: sug.category,
          title: sug.title,
          detail: sug.detail,
          sourceLabel: sug.sourceLabel,
          sourceType: 'note',
          sourceRefId: sug.sourceRefId,
          enabled: true,
          createdAt: sug.createdAt,
          isNew: true,
        };
        return {
          ...prev,
          memories: [newMemory, ...prev.memories],
          pendingHabitSuggestions: prev.pendingHabitSuggestions.filter((s) => s.id !== id),
        };
      });
      pushToast({
        kind: 'success',
        title: '已按你的选择记为长期习惯',
        description: '你可随时在「设置 → Agent 对我的了解」中修改、停用或删除。',
      });
    },
    [pushToast]
  );

  const dismissHabitSuggestion = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        pendingHabitSuggestions: prev.pendingHabitSuggestions.filter((s) => s.id !== id),
      }));
      pushToast({
        kind: 'info',
        title: '已跳过长期习惯绑定',
        description: '正式笔记仍可供后续问答与研究引用，不会强制绑定固定写作偏好。',
      });
    },
    [pushToast]
  );

  const saveTaskAsFormalNote = useCallback(
    (taskId: string) => {
      const task = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!task) return '';
      const cleanTitle = task.reportTitle.replace('（草稿）', '');
      const md = reportBlocksToMarkdown(cleanTitle, task.reportBlocks, task.citations);
      const noteId = createNote({
        title: cleanTitle,
        content: md,
        status: 'formal',
        topicIds: task.topicId ? [task.topicId] : [],
        tags: ['#研究综述', '#已审阅'],
        linkedSourceIds: task.citations
          .filter((c) => c.sourceScope === 'personal_source' && c.targetId)
          .map((c) => c.targetId!),
        linkedTaskId: task.id,
        citations: [...task.citations],
      });

      const sugId = genId('hsug');
      const suggestion: HabitSuggestion = {
        id: sugId,
        category: 'habit',
        title: `结构化沉淀偏好：保留量化对比与原句溯源（来自《${cleanTitle.slice(0, 16)}》）`,
        detail: `是否将本次正式笔记《${cleanTitle}》的结构风格记为长期习惯？勾选后才会在后续研究与问答中默认套用。`,
        sourceLabel: `正式笔记《${cleanTitle}》`,
        sourceRefId: noteId,
        createdAt: formatNow().slice(0, 10),
      };

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, savedAsNoteId: noteId } : t)),
        pendingHabitSuggestions: [
          suggestion,
          ...prev.pendingHabitSuggestions.filter((s) => s.sourceRefId !== noteId),
        ],
        exportConfig: {
          ...prev.exportConfig,
          items: [
            {
              id: genId('exp'),
              itemType: 'note',
              refId: noteId,
              title: cleanTitle,
              isDraft: false,
              selected: true,
              topicPath: task.topicId
                ? getTopicPathLabel(task.topicId, prev.topics).replace(/\s*\/\s*/g, '/')
                : '研究笔记',
              targetPath: `${prev.exportConfig.rootDir}/${
                task.topicId
                  ? getTopicPathLabel(task.topicId, prev.topics).replace(/\s*\/\s*/g, '/')
                  : '研究笔记'
              }/${cleanTitle}.md`,
              localContent: md,
            },
            ...prev.exportConfig.items,
          ],
        },
      }));

      pushToast({
        kind: 'memory',
        title: '正式笔记已保存并可供后续引用（未自动绑定长期习惯）',
        description: '如需将本次排版与对比方式记为长期习惯，可点击下方按钮主动确认。',
        actionLabel: '记为长期习惯',
        onAction: () => acceptHabitSuggestion(sugId),
        secondaryLabel: '仅本次有效',
        onSecondary: () => dismissHabitSuggestion(sugId),
      });

      return noteId;
    },
    [createNote, pushToast, acceptHabitSuggestion, dismissHabitSuggestion]
  );

  // Memory
  const toggleMemory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      memories: prev.memories.map((m) => (m.id === id ? { ...m, enabled: !m.enabled, isNew: false } : m)),
    }));
  }, []);

  const updateMemory = useCallback(
    (id: string, title: string, detail: string) => {
      setState((prev) => ({
        ...prev,
        memories: prev.memories.map((m) =>
          m.id === id ? { ...m, title: title.trim(), detail: detail.trim(), isNew: false } : m
        ),
      }));
      pushToast({ kind: 'success', title: '已更新该条 Agent 记忆' });
    },
    [pushToast]
  );

  const deleteMemory = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        memories: prev.memories.filter((m) => m.id !== id),
      }));
      pushToast({ kind: 'info', title: '已删除该条长期记忆，后续问答不再参考' });
    },
    [pushToast]
  );

  const addMemory = useCallback(
    (item: Omit<MemoryItem, 'id' | 'createdAt'>) => {
      setState((prev) => ({
        ...prev,
        memories: [
          { ...item, id: genId('mem'), createdAt: formatNow().slice(0, 10) },
          ...prev.memories,
        ],
      }));
      pushToast({ kind: 'success', title: '已手动添加偏好记忆' });
    },
    [pushToast]
  );

  // Notifications
  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    pushToast({ kind: 'info', title: '全部通知已标为已读（不影响其他工作数据）' });
  }, [pushToast]);

  // Settings & Export
  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'light' ? 'dark' : 'light',
      },
    }));
  }, []);

  const updateModelSettings = useCallback(
    (patch: { defaultModelTier?: ModelTier; usePlatformDefault?: boolean }) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast({ kind: 'success', title: '模型偏好设置已保存' });
    },
    [pushToast]
  );

  const updateNoteEditorMode = useCallback(
    (mode: 'single' | 'split') => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, defaultNoteEditorMode: mode },
      }));
      pushToast({
        kind: 'success',
        title: `已切换默认笔记编辑模式为「${mode === 'single' ? '单栏专注写作' : '左右分栏预览'}」`,
      });
    },
    [pushToast]
  );

  const updateReaderAppearance = useCallback(
    (patch: { readerFontSize?: 'normal' | 'large' | 'xlarge'; readerWidth?: 'medium' | 'wide' }) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    []
  );

  const addByokProvider = useCallback(
    (providerName: string, rawKey: string, defaultModel: string) => {
      const provider: ByokProvider = {
        id: genId('byok'),
        providerName: providerName.trim(),
        keyMask: maskApiKey(rawKey),
        enabled: true,
        defaultModel: defaultModel.trim() || 'auto',
        addedAt: formatNow().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          byokProviders: [...prev.settings.byokProviders, provider],
        },
      }));
      pushToast({
        kind: 'success',
        title: `已安全保存 ${provider.providerName} 密钥（掩码展示）`,
        description: '原型演示环境：密钥仅本地脱敏展示，不会回显明文或发起真实外网扣费。',
      });
    },
    [pushToast]
  );

  const toggleByokProvider = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        byokProviders: prev.settings.byokProviders.map((p) =>
          p.id === id ? { ...p, enabled: !p.enabled } : p
        ),
      },
    }));
  }, []);

  const deleteByokProvider = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        byokProviders: prev.settings.byokProviders.filter((p) => p.id !== id),
      },
    }));
  }, []);

  const updateExportSettings = useCallback((patch: Partial<KnowviaState['exportConfig']>) => {
    setState((prev) => ({
      ...prev,
      exportConfig: { ...prev.exportConfig, ...patch },
    }));
  }, []);

  const toggleExportItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      exportConfig: {
        ...prev.exportConfig,
        items: prev.exportConfig.items.map((i) =>
          i.id === id ? { ...i, selected: !i.selected } : i
        ),
      },
    }));
  }, []);

  const updateExportItemPath = useCallback((id: string, customPath: string) => {
    setState((prev) => ({
      ...prev,
      exportConfig: {
        ...prev.exportConfig,
        items: prev.exportConfig.items.map((i) =>
          i.id === id ? { ...i, customPath: customPath.trim() || undefined } : i
        ),
      },
    }));
  }, []);

  const resolveExportConflict = useCallback(
    (id: string, resolution: NonNullable<ExportItemConfig['conflictResolution']>) => {
      setState((prev) => ({
        ...prev,
        exportConfig: {
          ...prev.exportConfig,
          items: prev.exportConfig.items.map((i) =>
            i.id === id ? { ...i, conflictResolution: resolution } : i
          ),
        },
      }));
      pushToast({ kind: 'info', title: '已记录远端冲突处理方案' });
    },
    [pushToast]
  );

  const runExportPreview = useCallback(() => {
    setState((prev) => ({
      ...prev,
      exportConfig: {
        ...prev.exportConfig,
        lastPreviewedAt: formatNow(),
      },
    }));
  }, []);

  return (
    <KnowviaContext.Provider
      value={{
        state,
        route,
        navigate,
        agentDrawerOpen,
        setAgentDrawerOpen,
        activeConversationId,
        setActiveConversationId,
        pendingAgentAnchor,
        setPendingAgentAnchor,
        conversationAnchors,
        setConversationAnchor,
        conversationDrafts,
        setConversationDraft,
        contextRailSignal,
        requestContextRail,
        recordSourceProgress,
        recordNoteActivity,
        importModalOpen,
        importDefaultTopicId,
        openImportModal,
        closeImportModal,
        commandPaletteOpen,
        setCommandPaletteOpen,
        toasts,
        pushToast,
        dismissToast,
        inboxSources,
        activeSources,
        deletedSources,
        unreadNotificationCount,
        loginDemo,
        logoutToAuthPage,
        resetDemoData,
        importSources,
        attachSourceToTopic,
        organizeSources,
        moveBackToInbox,
        updateSourceTopicsAndTags,
        retryParseSource,
        supplyManualContent,
        softDeleteSource,
        restoreSource,
        createTopic,
        togglePinTopic,
        addHighlight,
        deleteHighlight,
        updateRelationStatus,
        createNote,
        generateSupplementDraftFromComparison,
        updateNoteDraftBuffer,
        discardNoteWorkingDraft,
        saveFormalNote,
        requestAiNoteEdit,
        acceptAiNoteEdit,
        rejectAiNoteEdit,
        restoreNoteVersion,
        triggerSimulatedNoteConflict,
        resolveNoteConflict,
        addCustomTemplate,
        addCustomQuickPrompt,
        openContextAgent,
        createConversation,
        togglePinConversation,
        renameConversation,
        deleteConversation,
        saveChatReplyAsDraftNote,
        updateConversationConfig,
        sendAgentMessage,
        createResearchTask,
        updateTaskPlan,
        startResearchTask,
        advanceRunningTaskStep,
        addTaskDirective,
        resumeFailedTask,
        adoptTaskToDraftNote,
        saveTaskAsFormalNote,
        triggerTaskModelNotice,
        toggleMemory,
        updateMemory,
        deleteMemory,
        addMemory,
        acceptHabitSuggestion,
        dismissHabitSuggestion,
        markNotificationRead,
        markAllNotificationsRead,
        toggleTheme,
        updateModelSettings,
        updateNoteEditorMode,
        updateReaderAppearance,
        demoDrawerOpen,
        setDemoDrawerOpen,
        addByokProvider,
        toggleByokProvider,
        deleteByokProvider,
        updateExportSettings,
        toggleExportItem,
        updateExportItemPath,
        resolveExportConflict,
        runExportPreview,
      }}
    >
      {children}
    </KnowviaContext.Provider>
  );
};

export function useKnowvia() {
  const ctx = useContext(KnowviaContext);
  if (!ctx) throw new Error('useKnowvia must be used inside KnowviaProvider');
  return ctx;
}
