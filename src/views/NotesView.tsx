import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Save,
  Sparkles,
  History,
  AlertTriangle,
  Check,
  X,
  RotateCcw,
  SplitSquareHorizontal,
  Code2,
  Eye,
  Link2,
  Bot,
  LayoutTemplate,
  Zap,
  MoreHorizontal,
  Columns2,
  Square,
  PanelLeft,
  PanelRightOpen,
  PanelRightClose,
  Github,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  BookOpen,
  FileText,
  Globe,
  ExternalLink,
  ListTree,
  Brain,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { DiffViewer } from '../components/ui/DiffViewer';
import { RichMarkdown } from '../components/ui/RichMarkdown';
import { ObsidianLiveEditor } from '../components/ui/ObsidianLiveEditor';
import { ContextAiPane } from '../components/ContextAiPane';
import { EvidenceCitation } from '../domain/types';

export const NotesView: React.FC<{ initialNoteId?: string }> = ({ initialNoteId }) => {
  const {
    state,
    navigate,
    createNote,
    updateNoteDraftBuffer,
    discardNoteWorkingDraft,
    saveFormalNote,
    requestAiNoteEdit,
    acceptAiNoteEdit,
    rejectAiNoteEdit,
    restoreNoteVersion,
    resolveNoteConflict,
    restoreSource,
    updateNoteEditorMode,
    recordNoteActivity,
    contextRailSignal,
    acceptHabitSuggestion,
    dismissHabitSuggestion,
  } = useKnowvia();

  const [selectedNoteId, setSelectedNoteId] = useState<string>(
    initialNoteId || state.notes[0]?.id || ''
  );
  const [filterStatus, setFilterStatus] = useState<'all' | 'formal' | 'draft'>('all');
  // Default Obsidian-like inline live preview ('live'), switchable to 'source' (源码) or 'split' (双栏)
  const [layoutMode, setLayoutMode] = useState<'single' | 'split'>(
    state.settings.defaultNoteEditorMode
  );
  const [singleSubMode, setSingleSubMode] = useState<'live' | 'source'>('live');
  const [noteListOpen, setNoteListOpen] = useState(true);
  // Narrow screen (<768px) single-page switching: never crush editor with a 268px sidebar on 390px!
  const [mobileStage, setMobileStage] = useState<'list' | 'editor'>(
    initialNoteId ? 'editor' : 'editor'
  );
  const [sourcesStripExpanded, setSourcesStripExpanded] = useState(false);
  const [rightRailOpen, setRightRailOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'outline' | 'sources' | 'ai' | 'evidence'>('outline');
  const [rightWidth, setRightWidth] = useState(340);
  const [selectedCitation, setSelectedCitation] = useState<EvidenceCitation | null>(null);

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareVersion, setCompareVersion] = useState<number | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [aiPromptModalOpen, setAiPromptModalOpen] = useState(false);
  const [aiPromptText, setAiPromptText] = useState('');
  const [showConflictPanel, setShowConflictPanel] = useState(false);

  const titleInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setLayoutMode(state.settings.defaultNoteEditorMode);
  }, [state.settings.defaultNoteEditorMode]);

  useEffect(() => {
    if (initialNoteId && state.notes.some((n) => n.id === initialNoteId)) {
      setSelectedNoteId(initialNoteId);
      setMobileStage('editor');
    }
  }, [initialNoteId, state.notes]);

  useEffect(() => {
    if (contextRailSignal && contextRailSignal.view === 'notes') {
      setRightRailOpen(true);
      if (contextRailSignal.tab === 'ai') setRightTab('ai');
    }
  }, [contextRailSignal]);

  const filteredNotes = useMemo(
    () =>
      state.notes.filter((n) => (filterStatus === 'all' ? true : n.status === filterStatus)),
    [state.notes, filterStatus]
  );

  const activeNote =
    state.notes.find((n) => n.id === selectedNoteId) || filteredNotes[0] || state.notes[0];

  const [titleBuf, setTitleBuf] = useState(
    activeNote?.status === 'formal' && activeNote.workingDraft
      ? activeNote.workingDraft.title
      : activeNote?.title || ''
  );
  const [contentBuf, setContentBuf] = useState(
    activeNote?.status === 'formal' && activeNote.workingDraft
      ? activeNote.workingDraft.content
      : activeNote?.content || ''
  );

  useEffect(() => {
    if (activeNote) {
      const hasWorkDraft = activeNote.status === 'formal' && Boolean(activeNote.workingDraft);
      setTitleBuf(hasWorkDraft ? activeNote.workingDraft!.title : activeNote.title);
      setContentBuf(hasWorkDraft ? activeNote.workingDraft!.content : activeNote.content);
      setCompareVersion(null);
      setShowConflictPanel(Boolean(activeNote.simulatedRemoteConflict));
      setSelectedCitation(null);
    }
  }, [
    activeNote?.id,
    activeNote?.currentVersion,
    activeNote?.content,
    Boolean(activeNote?.workingDraft),
    Boolean(activeNote?.simulatedRemoteConflict),
  ]);

  useEffect(() => {
    if (titleInputRef.current) {
      titleInputRef.current.style.height = 'auto';
      titleInputRef.current.style.height = `${titleInputRef.current.scrollHeight}px`;
    }
  }, [titleBuf, activeNote?.id]);

  // Extract headings for Outline tab
  const outlineHeadings = useMemo(() => {
    return contentBuf
      .split('\n')
      .filter((line) => /^#{1,3}\s+/.test(line.trim()))
      .map((line, idx) => {
        const match = line.trim().match(/^(#{1,3})\s+(.*)$/);
        return {
          id: `hd-${idx}`,
          level: match ? match[1].length : 2,
          text: match ? match[2].replace(/\*\*/g, '') : line,
        };
      });
  }, [contentBuf]);

  // Collect citations from note directly or fallback to linked task's citations if present
  const noteCitations = useMemo(() => {
    if (!activeNote) return [];
    if (activeNote.citations && activeNote.citations.length > 0) return activeNote.citations;
    if (activeNote.linkedTaskId) {
      const task = state.tasks.find((t) => t.id === activeNote.linkedTaskId);
      if (task?.citations?.length) return task.citations;
    }
    return [];
  }, [activeNote, state.tasks]);

  const pendingHabitForNote = useMemo(() => {
    if (!activeNote) return null;
    return (
      state.pendingHabitSuggestions.find((s) => s.sourceRefId === activeNote.id) ||
      state.pendingHabitSuggestions[0] ||
      null
    );
  }, [state.pendingHabitSuggestions, activeNote]);

  const handleBufferChange = (nextTitle: string, nextContent: string) => {
    setTitleBuf(nextTitle);
    setContentBuf(nextContent);
    if (activeNote) {
      updateNoteDraftBuffer(activeNote.id, nextTitle, nextContent);
      // Item 02: Only update recent activity for draft notes; formal note activity updates on explicit formal save!
      if (activeNote.status === 'draft') {
        recordNoteActivity(activeNote.id, '笔记草稿 · 刚刚编辑');
      }
    }
  };

  const handleSaveFormal = () => {
    if (!activeNote) return;
    const res = saveFormalNote(activeNote.id, '');
    if (res.conflict) {
      setShowConflictPanel(true);
    }
  };

  const handleOpenCitation = (cit: EvidenceCitation) => {
    setSelectedCitation(cit);
    setRightTab('evidence');
    setRightRailOpen(true);
  };

  const handleJumpToCitationTarget = (cit: EvidenceCitation) => {
    if (cit.sourceScope === 'personal_note' && cit.targetId) {
      setSelectedNoteId(cit.targetId);
      setMobileStage('editor');
      navigate({ view: 'notes', entityId: cit.targetId });
    } else if (cit.sourceScope === 'personal_source' && cit.targetId) {
      const pageMatch = cit.locatorLabel.match(/第\s*(\d+)\s*页/);
      const tsMatch = cit.locatorLabel.match(/(\d{2}):(\d{2})/);
      navigate({
        view: 'reader',
        entityId: cit.targetId,
        readerPage: pageMatch ? Number(pageMatch[1]) : undefined,
        readerTimestamp: tsMatch ? Number(tsMatch[1]) * 60 + Number(tsMatch[2]) : undefined,
      });
    } else if (cit.url) {
      window.open(cit.url, '_blank', 'noreferrer');
    }
  };

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (mv: MouseEvent) => {
      setRightWidth(Math.min(480, Math.max(290, startW + (startX - mv.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const noteQuickPrompts = state.quickPrompts.filter(
    (q) => q.scopeHint === 'note' || q.scopeHint === 'all'
  );

  const linkedCount =
    (activeNote?.linkedSourceIds.length || 0) +
    (activeNote?.linkedTaskId ? 1 : 0) +
    (noteCitations.length > 0 ? 1 : 0);

  return (
    <div className="h-full flex min-h-0 overflow-hidden relative">
      {/* Left Notes List: desktop collapsible rail (md+), full-screen stage on mobile (< md) */}
      <aside
        className={`${
          mobileStage === 'list' ? 'flex w-full md:w-[264px]' : 'hidden md:flex md:w-[264px]'
        } ${
          !noteListOpen ? 'md:!hidden' : ''
        } shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex-col h-full`}
      >
        <div className="p-3.5 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">全部笔记（{state.notes.length}）</span>
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="btn-ink px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              新建
            </button>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg text-xs">
            {[
              { id: 'all', label: '全部' },
              { id: 'formal', label: '正式' },
              { id: 'draft', label: '草稿' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterStatus(t.id as any)}
                className={`flex-1 py-1 rounded-md transition cursor-pointer ${
                  filterStatus === t.id
                    ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {filteredNotes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                setSelectedNoteId(n.id);
                setMobileStage('editor');
              }}
              className={`w-full text-left p-3.5 transition cursor-pointer space-y-1.5 ${
                activeNote?.id === n.id
                  ? 'bg-[var(--bg-active)]/75'
                  : 'hover:bg-[var(--bg-subtle)]/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className={`text-xs px-2 py-0.5 rounded-md font-medium ${
                    n.status === 'formal'
                      ? 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                      : 'bg-[var(--infer-bg)] text-[var(--infer-text)]'
                  }`}
                >
                  {n.status === 'formal' ? `正式 v${n.currentVersion}` : '草稿'}
                </span>
                {n.status === 'formal' && n.workingDraft && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--infer-bg)] text-[var(--infer-text)]">
                    未保存工作副本
                  </span>
                )}
                {n.citations && n.citations.length > 0 && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--accent)]">
                    {n.citations.length} 处溯源
                  </span>
                )}
                {n.pendingAiEdit && (
                  <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                    待确认 Diff
                  </span>
                )}
              </div>
              <div className="text-sm font-medium leading-snug break-words">{n.title}</div>
              <div className="text-xs text-[var(--text-muted)]">{n.updatedAt}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Editor Workspace: full width on mobile when editing! */}
      {activeNote ? (
        <div
          className={`${
            mobileStage === 'editor' ? 'flex' : 'hidden md:flex'
          } flex-1 min-w-0 flex-col h-full overflow-hidden bg-[var(--bg-app)]`}
        >
          {/* Clean, Responsive Editor Toolbar */}
          <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Mobile back to list button */}
              <button
                type="button"
                onClick={() => setMobileStage('list')}
                className="md:hidden px-2 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                笔记列表
              </button>

              {/* Desktop collapse list toggle */}
              <button
                type="button"
                onClick={() => setNoteListOpen((o) => !o)}
                className="hidden md:flex p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                title={noteListOpen ? '收起笔记列表' : '展开笔记列表'}
              >
                <PanelLeft className="w-4 h-4" />
              </button>

              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                  activeNote.status === 'formal'
                    ? 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                    : 'bg-[var(--infer-bg)] text-[var(--infer-text)]'
                }`}
              >
                {activeNote.status === 'formal' ? `正式 v${activeNote.currentVersion}` : '草稿'}
              </span>

              {/* Obsidian-like Live Inline Preview / Source switch */}
              {layoutMode === 'single' ? (
                <div className="flex items-center gap-0.5 p-0.5 bg-[var(--bg-subtle)] rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setSingleSubMode('live')}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                      singleSubMode === 'live'
                        ? 'bg-[var(--bg-surface)] font-medium shadow-xs text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    实时预览
                  </button>
                  <button
                    type="button"
                    onClick={() => setSingleSubMode('source')}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                      singleSubMode === 'source'
                        ? 'bg-[var(--bg-surface)] font-medium shadow-xs text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    源码
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] px-2.5 py-1 rounded-lg">
                  <SplitSquareHorizontal className="w-3.5 h-3.5" />
                  双栏对照
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 relative">
              <button
                type="button"
                onClick={() => {
                  setAiPromptText(noteQuickPrompts[0]?.promptTemplate || '');
                  setAiPromptModalOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI 改写建议</span>
                <span className="sm:hidden">AI 改写</span>
              </button>

              <button
                type="button"
                onClick={handleSaveFormal}
                className="btn-ink px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{activeNote.status === 'formal' ? '保存新版' : '保存正式'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRightRailOpen((o) => !o)}
                className={`p-1.5 sm:p-2 rounded-lg border transition cursor-pointer ${
                  rightRailOpen
                    ? 'bg-[var(--bg-active)] text-[var(--accent)] border-[var(--accent-border)]'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                }`}
                title={rightRailOpen ? '收起右栏（大纲/来源/AI）' : '展开右栏（大纲/来源/AI）'}
              >
                {rightRailOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>

              {/* Overflow menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((o) => !o)}
                  className="p-1.5 sm:p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                  title="排版模式与版本历史"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {moreMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setMoreMenuOpen(false)} />
                    <div className="absolute right-0 mt-1.5 w-[230px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-1.5 z-30 text-xs space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = layoutMode === 'single' ? 'split' : 'single';
                          setLayoutMode(next);
                          setMoreMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                      >
                        {layoutMode === 'single' ? (
                          <>
                            <Columns2 className="w-4 h-4 text-[var(--text-muted)]" />
                            切换为左右分栏预览
                          </>
                        ) : (
                          <>
                            <Square className="w-4 h-4 text-[var(--text-muted)]" />
                            切换为单栏行内预览
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateNoteEditorMode(layoutMode);
                          setMoreMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        将当前「{layoutMode === 'single' ? '单栏' : '分栏'}」设为默认
                      </button>
                      <div className="my-1 border-t border-[var(--border-subtle)]" />
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryOpen((h) => !h);
                          setMoreMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <History className="w-4 h-4 text-[var(--text-muted)]" />
                          版本历史与还原
                        </span>
                        <span className="text-[var(--text-muted)]">{activeNote.versions.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          navigate({ view: 'settings', settingsTab: 'export' });
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                      >
                        <Github className="w-4 h-4 text-[var(--text-muted)]" />
                        导出到 GitHub / Obsidian
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Collapsible Linked Sources Strip */}
          {linkedCount > 0 && (
            <div className="px-4 sm:px-6 py-2 bg-[var(--bg-subtle)]/55 border-b border-[var(--border-subtle)] text-xs shrink-0">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSourcesStripExpanded((e) => !e)}
                  className="flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>
                    关联来源 ({activeNote.linkedSourceIds.length})
                    {noteCitations.length > 0 ? ` · 可核验引用 (${noteCitations.length})` : ''}
                  </span>
                  {sourcesStripExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {noteCitations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRightTab('sources');
                      setRightRailOpen(true);
                    }}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    在右栏查看全部出处 →
                  </button>
                )}
              </div>

              {sourcesStripExpanded && (
                <div className="flex flex-wrap items-center gap-2 pt-2.5">
                  {activeNote.linkedSourceIds.map((sid) => {
                    const src = state.sources.find((s) => s.id === sid);
                    if (!src) return null;
                    if (src.deletedAt) {
                      return (
                        <span
                          key={sid}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)]"
                        >
                          <span>原资料已删除：{src.title.slice(0, 18)}…（笔记完好）</span>
                          <button
                            type="button"
                            onClick={() => restoreSource(sid)}
                            className="underline font-medium cursor-pointer"
                          >
                            恢复
                          </button>
                        </span>
                      );
                    }
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => navigate({ view: 'reader', entityId: sid })}
                        className="px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer text-left"
                      >
                        {src.title}
                      </button>
                    );
                  })}
                  {activeNote.linkedTaskId && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate({ view: 'task_detail', entityId: activeNote.linkedTaskId })
                      }
                      className="px-2.5 py-1 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      溯源至原研究任务
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Formal Note Working Copy Notice Bar (Item 02!) */}
          {activeNote.status === 'formal' && activeNote.workingDraft && (
            <div className="px-4 sm:px-6 py-2 bg-[var(--infer-bg)]/65 border-b border-[var(--infer-border)] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-[var(--infer-text)]">
                正在编辑工作副本（自动保存仅写入当前工作副本；未点击「保存新版」前，正式列表、研究、检索与导出仍读取原正式版 v
                {activeNote.currentVersion}）
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    discardNoteWorkingDraft(activeNote.id);
                    setTitleBuf(activeNote.title);
                    setContentBuf(activeNote.content);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  放弃工作副本
                </button>
                <button
                  type="button"
                  onClick={handleSaveFormal}
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white font-medium cursor-pointer"
                >
                  确认保存新版
                </button>
              </div>
            </div>
          )}

          {/* Opt-in Long-Term Habit Suggestion Bar (Never auto-bound!) */}
          {pendingHabitForNote && (
            <div className="px-4 sm:px-6 py-2.5 bg-[var(--accent-soft)]/55 border-b border-[var(--accent-border)] flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <Brain className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-semibold text-[var(--text-primary)]">
                    是否将此沉淀方式记为长期习惯？
                  </span>
                  <span className="text-[var(--text-secondary)] ml-1.5">
                    {pendingHabitForNote.title}（正式笔记已可供引用，长期偏好需你主动确认才绑定）
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => acceptHabitSuggestion(pendingHabitForNote.id)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white font-medium cursor-pointer"
                >
                  记为长期习惯
                </button>
                <button
                  type="button"
                  onClick={() => dismissHabitSuggestion(pendingHabitForNote.id)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  仅本次有效
                </button>
              </div>
            </div>
          )}

          {/* Main Editor Canvas + Unified Contextual Right Rail + Optional History Drawer */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
              <div
                className={`mx-auto space-y-5 ${
                  layoutMode === 'split'
                    ? 'max-w-[1280px]'
                    : state.settings.readerWidth === 'wide'
                    ? 'max-w-[1000px]'
                    : 'max-w-[820px]'
                }`}
              >
                {/* Concurrent Conflict Protection Panel */}
                {showConflictPanel && activeNote.simulatedRemoteConflict && (
                  <div className="rounded-xl border-2 border-[var(--danger-border)] bg-[var(--danger-bg)]/35 p-5 space-y-4">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-[var(--danger-text)]">
                          检测到并发编辑冲突（已保留双方内容，未静默覆盖）
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-1">
                          你在 v{activeNote.simulatedRemoteConflict.baseVersion} 基础上进行了编辑，但{' '}
                          {activeNote.simulatedRemoteConflict.remoteSourceLabel} 已保存了 v
                          {activeNote.simulatedRemoteConflict.remoteVersion}。请选择处理方式：
                        </div>
                      </div>
                    </div>

                    <DiffViewer
                      originalText={activeNote.simulatedRemoteConflict.remoteContent}
                      modifiedText={contentBuf}
                      originalLabel={`远端最新版本 v${activeNote.simulatedRemoteConflict.remoteVersion}`}
                      modifiedLabel="你当前的编辑内容"
                      mode="split"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          resolveNoteConflict(activeNote.id, 'merge_both');
                          setShowConflictPanel(false);
                        }}
                        className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--accent)] text-white cursor-pointer"
                      >
                        合并保留双方内容并保存
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resolveNoteConflict(activeNote.id, 'save_mine_as_new');
                          setShowConflictPanel(false);
                        }}
                        className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        将我的修改另存为新草稿副本
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resolveNoteConflict(activeNote.id, 'keep_remote');
                          setShowConflictPanel(false);
                        }}
                        className="px-3 py-2 rounded-lg text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        采用远端最新
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resolveNoteConflict(activeNote.id, 'keep_mine');
                          setShowConflictPanel(false);
                        }}
                        className="px-3 py-2 rounded-lg text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        以当前版本覆盖
                      </button>
                    </div>
                  </div>
                )}

                {/* AI Pending Edit Diff Confirmation */}
                {activeNote.pendingAiEdit && (
                  <div className="rounded-xl border-2 border-[var(--accent-border)] bg-[var(--accent-soft)]/35 p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--accent)] flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          AI 修改差异确认（同意前原文保持不变）
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-1">
                          {activeNote.pendingAiEdit.summary}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => rejectAiNoteEdit(activeNote.id)}
                          className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          放弃修改
                        </button>
                        <button
                          type="button"
                          onClick={() => acceptAiNoteEdit(activeNote.id)}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--fact-text)] text-white hover:opacity-90 flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          确认应用修改
                        </button>
                      </div>
                    </div>
                    <DiffViewer
                      originalText={activeNote.content}
                      modifiedText={activeNote.pendingAiEdit.proposedContent}
                      originalLabel={`当前原文 v${activeNote.currentVersion}`}
                      modifiedLabel="AI 建议修改后"
                      mode="unified"
                    />
                  </div>
                )}

                {/* Historical version diff preview */}
                {compareVersion !== null && (
                  <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold">
                        对比历史版本 v{compareVersion} 与当前版本 v{activeNote.currentVersion}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            restoreNoteVersion(activeNote.id, compareVersion);
                            setCompareVersion(null);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          还原至 v{compareVersion}（保留历史）
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompareVersion(null)}
                          className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          关闭
                        </button>
                      </div>
                    </div>
                    <DiffViewer
                      originalText={
                        activeNote.versions.find((v) => v.version === compareVersion)?.content || ''
                      }
                      modifiedText={activeNote.content}
                      originalLabel={`历史版本 v${compareVersion}`}
                      modifiedLabel={`当前内容 v${activeNote.currentVersion}`}
                      mode="unified"
                    />
                  </div>
                )}

                {/* Wrapping Multi-Line Readable Long Title */}
                <textarea
                  ref={titleInputRef}
                  rows={1}
                  value={titleBuf}
                  onChange={(e) => handleBufferChange(e.target.value, contentBuf)}
                  className="w-full text-xl sm:text-[26px] font-semibold bg-transparent focus:outline-none tracking-tight leading-snug pb-2.5 border-b border-[var(--border-subtle)] resize-none overflow-hidden break-words"
                  placeholder="输入笔记标题…"
                />

                {/* Editor Body: Obsidian Live Inline Preview (default) OR Source OR Split */}
                {layoutMode === 'single' ? (
                  singleSubMode === 'live' ? (
                    <ObsidianLiveEditor
                      value={contentBuf}
                      onChange={(next) => handleBufferChange(titleBuf, next)}
                      citations={noteCitations}
                      onSelectCitation={handleOpenCitation}
                    />
                  ) : (
                    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] overflow-hidden">
                      <div className="px-5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>Markdown 源码编辑模式</span>
                        <span>{contentBuf.length} 字</span>
                      </div>
                      <div className="px-5 py-5 sm:px-9 sm:py-7">
                        <textarea
                          value={contentBuf}
                          onChange={(e) => handleBufferChange(titleBuf, e.target.value)}
                          className="w-full min-h-[520px] font-mono-code text-[14.5px] leading-[1.85] bg-transparent focus:outline-none resize-y text-[var(--text-primary)]"
                          placeholder="输入 Markdown 源码…"
                        />
                      </div>
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col min-h-[540px]">
                      <div className="px-4 py-2 text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/65 border-b border-[var(--border-subtle)] flex items-center justify-between">
                        <span>Markdown 源码</span>
                        <span>{contentBuf.length} 字</span>
                      </div>
                      <textarea
                        value={contentBuf}
                        onChange={(e) => handleBufferChange(titleBuf, e.target.value)}
                        className="flex-1 w-full p-5 text-[14.5px] font-mono-code leading-[1.8] bg-transparent focus:outline-none resize-none min-h-[500px]"
                      />
                    </div>
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden min-h-[540px]">
                      <div className="px-4 py-2 text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/65 border-b border-[var(--border-subtle)]">
                        实时排版预览（支持点击 [编号] 核验原文）
                      </div>
                      <div className="p-6 text-[15px]">
                        <RichMarkdown
                          content={contentBuf}
                          citations={noteCitations}
                          onSelectCitation={handleOpenCitation}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Clickable Citations Footer preserved in both Draft & Formal notes! */}
                {noteCitations.length > 0 && (
                  <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                    <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                      可核验溯源出处（点击编号或条目查看原句并返回原文）
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {noteCitations.map((cit) => (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => handleOpenCitation(cit)}
                          className={`w-full text-left py-2.5 px-2 -mx-2 rounded-lg text-xs sm:text-sm transition flex items-start justify-between gap-3 cursor-pointer ${
                            selectedCitation?.id === cit.id
                              ? 'bg-[var(--accent-soft)]/55'
                              : 'hover:bg-[var(--bg-subtle)]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-code text-xs font-semibold text-[var(--accent)]">
                                [{cit.index}]
                              </span>
                              <span className="font-medium break-words">{cit.title}</span>
                            </div>
                            <div className="text-xs text-[var(--text-muted)] mt-0.5 pl-5">
                              定位：{cit.locatorLabel}
                            </div>
                          </div>
                          <span className="text-xs text-[var(--accent)] shrink-0 mt-0.5">核验</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* Unified Contextual Right Rail for Notes (大纲 | 关联来源 | AI | 出处核验) */}
            {rightRailOpen && (
              <aside
                style={{ width: `${rightWidth}px` }}
                className="fixed inset-y-0 right-0 z-30 lg:relative lg:inset-auto lg:z-auto max-w-[92vw] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col h-full overflow-hidden shadow-[var(--shadow-lg)] lg:shadow-none"
              >
                <div
                  onMouseDown={startRightResize}
                  title="拖拽调整右栏宽度"
                  className="hidden lg:block absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize hover:bg-[var(--accent)]/30 transition z-10"
                />
                <div className="px-3.5 pt-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-1.5 shrink-0">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {[
                      { id: 'outline', label: '大纲' },
                      { id: 'sources', label: `关联 (${noteCitations.length || activeNote.linkedSourceIds.length})` },
                      ...(selectedCitation ? [{ id: 'evidence', label: `核验 [${selectedCitation.index}]` }] : []),
                      { id: 'ai', label: 'AI' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setRightTab(t.id as any)}
                        className={`px-2 py-2 text-xs font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
                          rightTab === t.id
                            ? 'border-[var(--accent)] text-[var(--accent)]'
                            : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightRailOpen(false)}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {rightTab === 'ai' ? (
                  <div className="flex-1 min-h-0">
                    <ContextAiPane
                      defaultContextType={
                        activeNote.topicIds[0] ? 'topic' : 'global'
                      }
                      defaultContextId={activeNote.topicIds[0]}
                      onSelectCitation={handleOpenCitation}
                    />
                  </div>
                ) : rightTab === 'evidence' && selectedCitation ? (
                  <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-subtle)]">
                      {selectedCitation.sourceScope === 'personal_note' ? (
                        <>
                          <FileText className="w-3.5 h-3.5 text-[var(--fact-text)]" />
                          来自你的个人正式笔记
                        </>
                      ) : selectedCitation.sourceScope === 'public_web' ? (
                        <>
                          <Globe className="w-3.5 h-3.5 text-[var(--synth-text)]" />
                          来自公开互联网检索
                        </>
                      ) : (
                        <>
                          <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                          来自你的个人资料库
                        </>
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-semibold leading-snug">
                        [{selectedCitation.index}] {selectedCitation.title}
                      </div>
                      <div className="text-xs font-mono-code text-[var(--accent)] mt-1">
                        定位：{selectedCitation.locatorLabel}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--hl-yellow)]/45 border border-[var(--border-subtle)] p-4 text-sm leading-relaxed">
                      “{selectedCitation.quote}”
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToCitationTarget(selectedCitation)}
                      className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      {selectedCitation.sourceScope === 'personal_note'
                        ? '跳去查看原笔记'
                        : selectedCitation.sourceScope === 'public_web'
                        ? '打开公开网络原址'
                        : '跳去阅读器对应位置'}
                    </button>
                  </div>
                ) : rightTab === 'outline' ? (
                  <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    <div className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5 pb-1">
                      <ListTree className="w-3.5 h-3.5" />
                      笔记大纲
                    </div>
                    {outlineHeadings.length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)] py-4">
                        暂无标题大纲，使用 `# / ##` 即可自动生成结构目录。
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {outlineHeadings.map((h) => (
                          <li
                            key={h.id}
                            style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                            className="text-xs text-[var(--text-secondary)] py-1 leading-snug"
                          >
                            {h.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--text-muted)]">
                        可核验引用（{noteCitations.length}）
                      </div>
                      {noteCitations.length === 0 ? (
                        <div className="text-xs text-[var(--text-muted)]">
                          本笔记暂无结构化引用；从研究报告采纳或阅读器摘录将自动保留可点击出处。
                        </div>
                      ) : (
                        noteCitations.map((cit) => (
                          <button
                            key={cit.id}
                            type="button"
                            onClick={() => handleOpenCitation(cit)}
                            className="w-full text-left p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] space-y-1 cursor-pointer"
                          >
                            <div className="text-xs font-semibold flex items-center gap-1.5">
                              <span className="font-mono-code text-[var(--accent)]">
                                [{cit.index}]
                              </span>
                              <span className="line-clamp-1">{cit.title}</span>
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {cit.locatorLabel}
                            </div>
                          </button>
                        ))
                      )}
                    </div>

                    {activeNote.linkedSourceIds.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
                        <div className="text-xs font-semibold text-[var(--text-muted)]">
                          关联资料（{activeNote.linkedSourceIds.length}）
                        </div>
                        {activeNote.linkedSourceIds.map((sid) => {
                          const src = state.sources.find((s) => s.id === sid);
                          if (!src) return null;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => navigate({ view: 'reader', entityId: sid })}
                              className="w-full text-left p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium cursor-pointer"
                            >
                              {src.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </aside>
            )}

            {/* Version History Side Rail */}
            {historyOpen && (
              <aside className="fixed inset-y-0 right-0 z-30 lg:static lg:z-auto w-[290px] max-w-[90vw] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 overflow-y-auto space-y-4 shadow-[var(--shadow-lg)] lg:shadow-none">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">版本历史</span>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  还原旧版本会生成一个全新版本号，绝不抹掉中间历史。
                </p>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {[...activeNote.versions].reverse().map((v) => (
                    <div
                      key={v.version}
                      className={`py-3.5 space-y-1.5 ${
                        compareVersion === v.version
                          ? 'bg-[var(--accent-soft)]/35 px-2 -mx-2 rounded-lg'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-code font-semibold">v{v.version}</span>
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          {v.kind === 'ai_diff_confirmed'
                            ? 'AI Diff 确认'
                            : v.kind === 'restored'
                            ? '历史还原'
                            : '正式保存'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {v.summary}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">{v.createdAt}</div>
                      {v.version !== activeNote.currentVersion && (
                        <div className="flex items-center gap-3 pt-1 text-xs">
                          <button
                            type="button"
                            onClick={() => setCompareVersion(v.version)}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            对比差异
                          </button>
                          <button
                            type="button"
                            onClick={() => restoreNoteVersion(activeNote.id, v.version)}
                            className="text-[var(--text-secondary)] hover:underline cursor-pointer"
                          >
                            还原此版
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </aside>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
          暂无笔记，点击「新建」开始记录。
        </div>
      )}

      {/* Template Picker Modal */}
      {templateModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setTemplateModalOpen(false)}
        >
          <div
            className="w-full max-w-[580px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-[var(--accent)]" />
                选择模板新建笔记
              </h3>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto">
              {state.templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    const id = createNote({
                      title: `${tpl.name}（新草稿）`,
                      content: tpl.content,
                      status: 'draft',
                      topicIds: ['topic-cardio'],
                      templateId: tpl.id,
                    });
                    setSelectedNoteId(id);
                    setMobileStage('editor');
                    setTemplateModalOpen(false);
                  }}
                  className="text-left p-4 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-subtle)]/50 transition cursor-pointer"
                >
                  <div className="text-xs text-[var(--accent)] mb-1">{tpl.category}</div>
                  <div className="text-sm font-semibold mb-1">{tpl.name}</div>
                  <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-[var(--border-subtle)] text-xs">
              <button
                type="button"
                onClick={() => {
                  const id = createNote({
                    title: '未命名空白笔记',
                    content: '# 未命名笔记\n\n开始记录你的思考…',
                    status: 'draft',
                    topicIds: [],
                  });
                  setSelectedNoteId(id);
                  setMobileStage('editor');
                  setTemplateModalOpen(false);
                }}
                className="text-[var(--text-secondary)] hover:underline cursor-pointer"
              >
                从空白 Markdown 创建
              </button>
              <button
                type="button"
                onClick={() => {
                  setTemplateModalOpen(false);
                  navigate({ view: 'settings', settingsTab: 'prompts' });
                }}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                管理自定义模板 →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Edit Quick Prompt Modal */}
      {aiPromptModalOpen && activeNote && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setAiPromptModalOpen(false)}
        >
          <div
            className="w-full max-w-[540px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              让 Agent 提出改写建议（先看 Diff 再决定）
            </h3>
            <div className="flex flex-wrap gap-2">
              {noteQuickPrompts.map((qp) => (
                <button
                  key={qp.id}
                  type="button"
                  onClick={() => setAiPromptText(qp.promptTemplate)}
                  className="px-3 py-1 rounded-full text-xs bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3 h-3" />
                  {qp.name}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={aiPromptText}
              onChange={(e) => setAiPromptText(e.target.value)}
              placeholder="告诉 Agent 你希望如何补充或重构这篇笔记…"
              className="w-full p-3.5 rounded-lg text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAiPromptModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  requestAiNoteEdit(activeNote.id, aiPromptText);
                  setAiPromptModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent)] text-white cursor-pointer"
              >
                生成 Diff 审阅建议
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
