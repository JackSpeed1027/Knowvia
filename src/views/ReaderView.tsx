import React, { useState, useEffect, useMemo } from 'react';
import {
  ExternalLink,
  Sparkles,
  Highlighter,
  MessageSquarePlus,
  BookmarkCheck,
  Lock,
  AlertTriangle,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Trash2,
  GitCompare,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  FileEdit,
  Zap,
  Type,
  Columns2,
  FilePlus2,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import {
  ParseStatusBadge,
  AiStatusBadge,
  RelationTypeBadge,
} from '../components/ui/Badges';
import { SourceIconTile } from '../components/ui/VisualIcons';
import { ContextAiPane } from '../components/ContextAiPane';
import { AnchorLocator, HighlightColor, KnowledgeRelation } from '../domain/types';
import { formatSeconds } from '../utils/helpers';

export const ReaderView: React.FC<{
  sourceId: string;
  initialPage?: number;
  initialTimestamp?: number;
  initialSectionId?: string;
}> = ({ sourceId, initialPage, initialTimestamp, initialSectionId }) => {
  const {
    state,
    navigate,
    addHighlight,
    deleteHighlight,
    updateRelationStatus,
    openContextAgent,
    supplyManualContent,
    organizeSources,
    updateReaderAppearance,
    recordSourceProgress,
    contextRailSignal,
    generateSupplementDraftFromComparison,
  } = useKnowvia();

  const source = state.sources.find((s) => s.id === sourceId);
  const [aaOpen, setAaOpen] = useState(false);

  const [pdfPage, setPdfPage] = useState(initialPage || 1);
  const [videoTime, setVideoTime] = useState(initialTimestamp || 45);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [rightRailOpen, setRightRailOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightWidth, setRightWidth] = useState(348);
  const [rightTab, setRightTab] = useState<'preview' | 'highlights' | 'ai' | 'discussion'>('preview');
  const [compareRelation, setCompareRelation] = useState<KnowledgeRelation | null>(null);

  const [selectionAnchor, setSelectionAnchor] = useState<AnchorLocator | null>(null);
  const [quickPromptMenuOpen, setQuickPromptMenuOpen] = useState(false);

  const [lockedAnchor, setLockedAnchor] = useState<AnchorLocator | null>(null);
  const [hlColor, setHlColor] = useState<HighlightColor>('yellow');
  const [hlNote, setHlNote] = useState('');
  const [hlDest, setHlDest] = useState<'annotation_only' | 'append_note' | 'new_note'>('annotation_only');
  const [targetNoteId, setTargetNoteId] = useState(state.notes[0]?.id || '');
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    setPdfPage(initialPage || 1);
    setVideoTime(initialTimestamp || 45);
    setVideoPlaying(false);
    setSelectionAnchor(null);
    setCompareRelation(null);
  }, [sourceId, initialPage, initialTimestamp]);

  // Smoothly scroll to restored article section when coming from Home Continue Learning
  useEffect(() => {
    if (!initialSectionId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`reader-sec-${initialSectionId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [initialSectionId, sourceId]);

  // Listen to unified contextual AI rail request (never spawns a 4th column!)
  useEffect(() => {
    if (contextRailSignal && contextRailSignal.view === 'reader') {
      setRightRailOpen(true);
      if (contextRailSignal.tab === 'ai') setRightTab('ai');
    }
  }, [contextRailSignal]);

  // Record real reading progress for Home Continue Learning!
  useEffect(() => {
    if (!source) return;
    if (source.type === 'pdf' && source.pdfPages && source.pdfPages.length > 0) {
      const pg = source.pdfPages.find((p) => p.pageNumber === pdfPage);
      recordSourceProgress(source.id, {
        pdfPage,
        locatorLabel: `PDF · 停在第 ${pdfPage} 页${pg ? `（${pg.heading.slice(0, 14)}）` : ''}`,
        progressPercent: Math.round((pdfPage / source.pdfPages.length) * 100),
      });
    } else if (source.type === 'video' && source.video) {
      const ch = [...source.video.chapters].reverse().find((c) => videoTime >= c.startSec);
      recordSourceProgress(source.id, {
        videoSec: videoTime,
        locatorLabel: `课程视频 · 播至 ${formatSeconds(videoTime)}${ch ? `（${ch.title.slice(0, 14)}）` : ''}`,
        progressPercent: Math.min(100, Math.round((videoTime / Math.max(1, source.video.durationSec)) * 100)),
      });
    } else if (source.sections && source.sections.length > 0) {
      const sec =
        source.sections.find((s) => s.id === initialSectionId) || source.sections[0];
      recordSourceProgress(source.id, {
        sectionId: sec.id,
        locatorLabel: `网页文章 · 读至 ${sec.heading.slice(0, 26)}`,
        progressPercent: 45,
      });
    }
  }, [source?.id, pdfPage, source?.type]);

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (mv: MouseEvent) => {
      setRightWidth(Math.min(500, Math.max(300, startW + (startX - mv.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  useEffect(() => {
    if (!videoPlaying || !source?.video) return;
    const maxSec = source.video.durationSec;
    const timer = window.setInterval(() => {
      setVideoTime((t) => (t + 1 >= maxSec ? 0 : t + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [videoPlaying, source?.video]);

  const sourceHighlights = useMemo(
    () => state.highlights.filter((h) => h.sourceId === sourceId),
    [state.highlights, sourceId]
  );

  const sourceRelations = useMemo(
    () =>
      state.relations.filter(
        (r) =>
          r.status !== 'dismissed' &&
          (r.fromSourceId === sourceId || (r.targetType === 'source' && r.targetId === sourceId))
      ),
    [state.relations, sourceId]
  );

  if (!source) {
    return (
      <div className="p-12 text-center text-sm text-[var(--text-muted)]">
        未找到该资料，请返回全部资料列表。
      </div>
    );
  }

  const viewMovedAwayFromAnchor = useMemo(() => {
    if (!lockedAnchor || lockedAnchor.sourceId !== source.id) return null;
    if (lockedAnchor.locatorType === 'pdf_page') {
      if (`p.${pdfPage}` !== lockedAnchor.locatorValue) {
        return `当前已翻至第 ${pdfPage} 页`;
      }
    }
    if (lockedAnchor.locatorType === 'timestamp') {
      const [m, s] = lockedAnchor.locatorValue.split(':').map(Number);
      const anchorSec = (m || 0) * 60 + (s || 0);
      if (Math.abs(videoTime - anchorSec) > 15) {
        return `当前播放进度已移至 ${formatSeconds(videoTime)}`;
      }
    }
    return null;
  }, [lockedAnchor, source.id, pdfPage, videoTime]);

  const captureAnchorFromBlock = (
    locatorType: AnchorLocator['locatorType'],
    locatorValue: string,
    locatorLabel: string,
    fallbackText: string
  ) => {
    const sel = window.getSelection()?.toString().trim();
    const quote = sel && sel.length >= 4 ? sel : fallbackText;
    setSelectionAnchor({
      sourceId: source.id,
      sourceTitle: source.title,
      sourceType: source.type,
      contentVersion: source.contentVersion,
      locatorType,
      locatorValue,
      locatorLabel,
      quote,
    });
    setQuickPromptMenuOpen(false);
  };

  const handleOpenExcerptComposer = (anchor: AnchorLocator, color: HighlightColor = 'yellow') => {
    setLockedAnchor({ ...anchor });
    setHlColor(color);
    setHlNote('');
    setSelectionAnchor(null);
  };

  const handleAskAgentWithAnchor = (anchor: AnchorLocator, promptPrefix?: string) => {
    setSelectionAnchor(null);
    openContextAgent({
      contextType: 'source',
      contextId: source.id,
      anchor,
      prefillPrompt: promptPrefix,
    });
    setRightTab('ai');
    setRightRailOpen(true);
  };

  const handleAskAboutRelation = (rel: KnowledgeRelation) => {
    const otherTitle =
      rel.targetType === 'note'
        ? state.notes.find((n) => n.id === rel.targetId)?.title
        : state.sources.find((s) => s.id === rel.targetId)?.title;
    const anchor: AnchorLocator | null = rel.sourceQuote
      ? {
          sourceId: source.id,
          sourceTitle: source.title,
          sourceType: source.type,
          contentVersion: source.contentVersion,
          locatorType: source.type === 'pdf' ? 'pdf_page' : 'section',
          locatorValue: rel.sourceLocator || 'overview',
          locatorLabel: rel.sourceLocator || rel.evidence,
          quote: rel.sourceQuote,
        }
      : null;
    openContextAgent({
      contextType: 'source',
      contextId: source.id,
      anchor,
      prefillPrompt: `请结合当前资料与我的旧记录《${otherTitle || '相关笔记'}》，具体解释这处「${
        rel.relationType === 'conflict' ? '分歧' : rel.relationType === 'overlap' ? '重叠' : '补充'
      }」的核心差异与取舍建议：${rel.reason}`,
    });
    setCompareRelation(null);
    setRightTab('ai');
    setRightRailOpen(true);
  };

  const handleSaveLockedExcerpt = () => {
    if (!lockedAnchor) return;
    addHighlight(lockedAnchor, hlColor, hlNote, hlDest, targetNoteId);
    setLockedAnchor(null);
    setHlNote('');
    setRightTab('highlights');
    setRightRailOpen(true);
  };

  const renderHighlightedQuoteStyle = (text: string) => {
    const matched = sourceHighlights.find((h) => text.includes(h.anchor.quote.slice(0, 18)));
    if (!matched) return text;
    const bgMap: Record<HighlightColor, string> = {
      yellow: 'var(--hl-yellow)',
      green: 'var(--hl-green)',
      blue: 'var(--hl-blue)',
      pink: 'var(--hl-pink)',
    };
    return (
      <mark
        style={{ backgroundColor: bgMap[matched.color], color: 'inherit' }}
        className="px-0.5 rounded-xs"
      >
        {text}
      </mark>
    );
  };

  const readerQuickPrompts = state.quickPrompts.filter(
    (q) => q.scopeHint === 'reader' || q.scopeHint === 'all'
  );

  const proseSizeStyle =
    state.settings.readerFontSize === 'xlarge'
      ? { fontSize: '18.5px', lineHeight: '1.95' }
      : state.settings.readerFontSize === 'large'
      ? { fontSize: '17px', lineHeight: '1.92' }
      : { fontSize: '16px', lineHeight: '1.88' };

  const containerWidthClass =
    source.type === 'video'
      ? 'max-w-[1280px]'
      : state.settings.readerWidth === 'wide'
      ? 'max-w-[1060px]'
      : 'max-w-[820px]';

  return (
    <div className="h-full flex min-h-0 overflow-hidden">
      {/* Main Spacious Book-Like Reading Canvas */}
      <div className="flex-1 min-w-0 h-full overflow-y-auto relative">
        <div className={`${containerWidthClass} mx-auto px-6 sm:px-10 py-8 pb-36 transition-all duration-200`}>
          {/* Clean Header */}
          <header className="space-y-4 pb-6 border-b border-[var(--border-subtle)] mb-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <SourceIconTile type={source.type} size="sm" />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {source.domain}
                </span>
                {(source.parseStatus !== 'parsed' || source.aiStatus !== 'ready') && (
                  <>
                    <ParseStatusBadge status={source.parseStatus} />
                    <AiStatusBadge status={source.aiStatus} />
                  </>
                )}
                {source.organizeStatus === 'inbox' && (
                  <button
                    type="button"
                    onClick={() =>
                      organizeSources(
                        [source.id],
                        source.recommendedTopicIds,
                        source.recommendedTags,
                        'ai_recommended'
                      )
                    }
                    className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                  >
                    归类整理
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 relative">
                {/* Aa Typography & Width Control */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAaOpen((o) => !o)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                    title="字号与版宽"
                  >
                    <Type className="w-3.5 h-3.5" />
                    Aa
                  </button>
                  {aaOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setAaOpen(false)} />
                      <div className="absolute right-0 mt-2 w-[240px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-4 z-30 space-y-3.5 text-xs">
                        <div className="space-y-1.5">
                          <div className="text-[var(--text-muted)] font-medium">阅读字号</div>
                          <div className="grid grid-cols-3 gap-1 bg-[var(--bg-subtle)] p-1 rounded-xl">
                            {(
                              [
                                { id: 'normal', label: '标准' },
                                { id: 'large', label: '偏大' },
                                { id: 'xlarge', label: '大字' },
                              ] as const
                            ).map((sz) => (
                              <button
                                key={sz.id}
                                type="button"
                                onClick={() => updateReaderAppearance({ readerFontSize: sz.id })}
                                className={`py-1 rounded-lg cursor-pointer ${
                                  state.settings.readerFontSize === sz.id
                                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] font-medium shadow-xs'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {sz.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[var(--text-muted)] font-medium">页面版宽</div>
                          <div className="grid grid-cols-2 gap-1 bg-[var(--bg-subtle)] p-1 rounded-xl">
                            {(
                              [
                                { id: 'medium', label: '舒适适中' },
                                { id: 'wide', label: '宽屏舒展' },
                              ] as const
                            ).map((w) => (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => updateReaderAppearance({ readerWidth: w.id })}
                                className={`py-1 rounded-lg cursor-pointer ${
                                  state.settings.readerWidth === w.id
                                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] font-medium shadow-xs'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {w.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    openContextAgent({ contextType: 'source', contextId: source.id });
                    setRightTab('ai');
                    setRightRailOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  问本篇
                </button>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  原站
                </a>
                <button
                  type="button"
                  onClick={() => setRightRailOpen((o) => !o)}
                  className="px-3 py-1.5 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1.5 cursor-pointer"
                >
                  {rightRailOpen ? (
                    <>
                      <PanelRightClose className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">专注</span>
                    </>
                  ) : (
                    <>
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">预览</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight leading-snug">
              {source.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
              <span>{source.author}</span>
              <span>·</span>
              <span>{source.publishedAt}</span>
            </div>
          </header>

          {/* Selection Floating Bar */}
          {selectionAnchor && (
            <div className="sticky top-3 z-20 mb-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--shadow-md)] p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[var(--accent)] flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  已选中：{selectionAnchor.locatorLabel}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  “{selectionAnchor.quote}”
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['yellow', 'green', 'blue', 'pink'] as HighlightColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={`高亮（${c}）`}
                    onClick={() => addHighlight(selectionAnchor, c, '', 'annotation_only')}
                    className="w-5 h-5 rounded-full border border-[var(--border-strong)] cursor-pointer hover:scale-110 transition"
                    style={{ backgroundColor: `var(--hl-${c})` }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => handleOpenExcerptComposer(selectionAnchor)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  批注 / 摘录
                </button>
                <button
                  type="button"
                  onClick={() => handleAskAgentWithAnchor(selectionAnchor)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  问 Agent
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setQuickPromptMenuOpen((o) => !o)}
                    className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    指令
                  </button>
                  {quickPromptMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-[250px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-1.5 z-30">
                      {readerQuickPrompts.map((qp) => (
                        <button
                          key={qp.id}
                          type="button"
                          onClick={() =>
                            handleAskAgentWithAnchor(selectionAnchor, qp.promptTemplate)
                          }
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <div className="text-xs font-medium">{qp.name}</div>
                          <div className="text-xs text-[var(--text-muted)] line-clamp-1">
                            {qp.description}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectionAnchor(null)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Failed Source Fallback */}
          {source.parseStatus === 'failed' && (
            <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)]/45 p-6 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[var(--danger-text)] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-[var(--danger-text)]">
                    正文解析受限，已保留书签与原站链接
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {source.parseError}
                  </p>
                </div>
              </div>
              <div className="space-y-2.5 pt-2">
                <label className="block text-sm font-medium">
                  粘贴你合法获取的正文片段（保存后立刻恢复全文阅读与 AI 预览）：
                </label>
                <textarea
                  rows={5}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="粘贴正文段落…"
                  className="w-full p-3.5 rounded-lg text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                />
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => supplyManualContent(source.id, manualText)}
                    className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent)] text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileEdit className="w-4 h-4" />
                    保存补充正文
                  </button>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    前往原站阅读 ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* PDF Reader */}
          {source.type === 'pdf' && source.pdfPages && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] sticky top-0 z-10 shadow-[var(--shadow-sm)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pdfPage <= 1}
                    onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-medium font-mono-code">
                    第 {pdfPage} 页 / 共 {source.pdfPages.length} 页
                  </span>
                  <button
                    type="button"
                    disabled={pdfPage >= source.pdfPages.length}
                    onClick={() =>
                      setPdfPage((p) => Math.min(source.pdfPages!.length, p + 1))
                    }
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {source.pdfPages.map((pg) => (
                    <button
                      key={pg.pageNumber}
                      type="button"
                      onClick={() => setPdfPage(pg.pageNumber)}
                      className={`px-2.5 py-1 rounded-md text-xs cursor-pointer ${
                        pdfPage === pg.pageNumber
                          ? 'bg-[var(--accent)] text-white font-medium'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      P{pg.pageNumber}
                    </button>
                  ))}
                </div>
              </div>

              {source.pdfPages
                .filter((pg) => pg.pageNumber === pdfPage)
                .map((pg) => (
                  <article
                    key={pg.pageNumber}
                    style={proseSizeStyle}
                    className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-7 py-8 sm:px-11 sm:py-10 shadow-[var(--shadow-sm)] reader-prose"
                  >
                    <div className="text-xs font-mono-code text-[var(--text-muted)] mb-4 pb-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                      <span>PDF 分页阅读 · 第 {pg.pageNumber} 页</span>
                      <span>{source.domain}</span>
                    </div>
                    <h2 className="!mt-1">{pg.heading}</h2>
                    {pg.paragraphs.map((para, idx) => (
                      <div
                        key={para.id}
                        onMouseUp={() => {
                          const sel = window.getSelection()?.toString().trim();
                          if (sel && sel.length >= 4) {
                            captureAnchorFromBlock(
                              'pdf_page',
                              `p.${pg.pageNumber}`,
                              `第 ${pg.pageNumber} 页 · 第 ${idx + 1} 段`,
                              para.text
                            );
                          }
                        }}
                        className="group relative rounded-lg px-3 -mx-3 py-1.5 hover:bg-[var(--bg-subtle)]/55 transition"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            captureAnchorFromBlock(
                              'pdf_page',
                              `p.${pg.pageNumber}`,
                              `第 ${pg.pageNumber} 页 · 第 ${idx + 1} 段`,
                              para.text
                            )
                          }
                          className="opacity-0 group-hover:opacity-100 absolute -top-2.5 right-2 px-2.5 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xs text-xs text-[var(--accent)] flex items-center gap-1 transition cursor-pointer"
                        >
                          <Highlighter className="w-3.5 h-3.5" />
                          选段操作
                        </button>
                        <p className="!mb-2">{renderHighlightedQuoteStyle(para.text)}</p>
                      </div>
                    ))}
                  </article>
                ))}
            </div>
          )}

          {/* Video + Transcript Reader (Clean player + chapters strip below player, split nicely when wide) */}
          {source.type === 'video' && source.video && (
            <div className={`grid grid-cols-1 ${rightRailOpen ? '2xl:grid-cols-12' : 'xl:grid-cols-12'} gap-6 items-start`}>
              <div className={`${rightRailOpen ? '2xl:col-span-6 2xl:sticky 2xl:top-4' : 'xl:col-span-6 xl:sticky xl:top-4'} space-y-3`}>
                <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#161821] text-white shadow-[var(--shadow-md)]">
                  <div className="aspect-video w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#232735] via-[#1c2130] to-[#13151c] relative">
                    <span className="absolute top-3.5 left-3.5 px-2.5 py-1 rounded-lg bg-black/35 text-xs text-white/85">
                      {source.video.platform}
                    </span>
                    <div className="text-xs text-white/65 mb-2 max-w-md">
                      {[...source.video.chapters]
                        .reverse()
                        .find((c) => videoTime >= c.startSec)?.title || source.video.chapters[0]?.title}
                    </div>
                    <div className="text-base sm:text-lg font-medium max-w-md mb-5 leading-snug">
                      {source.title}
                    </div>
                    <button
                      type="button"
                      onClick={() => setVideoPlaying((p) => !p)}
                      className="w-13 h-13 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center transition cursor-pointer"
                    >
                      {videoPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                    </button>
                  </div>

                  <div className="px-4 py-3 bg-[#101218] flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setVideoPlaying((p) => !p)}
                      className="text-white/90 hover:text-white cursor-pointer"
                    >
                      {videoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={source.video.durationSec}
                      value={videoTime}
                      onChange={(e) => {
                        const sec = Number(e.target.value);
                        setVideoTime(sec);
                        recordSourceProgress(source.id, {
                          videoSec: sec,
                          locatorLabel: `课程视频 · 播至 ${formatSeconds(sec)}`,
                          progressPercent: Math.min(
                            100,
                            Math.round((sec / Math.max(1, source.video!.durationSec)) * 100)
                          ),
                        });
                      }}
                      className="flex-1 accent-[var(--accent)] cursor-pointer"
                    />
                    <span className="text-xs font-mono-code text-white/80 shrink-0">
                      {formatSeconds(videoTime)} / {formatSeconds(source.video.durationSec)}
                    </span>
                  </div>
                </div>

                {/* Clean Light Chapter Navigation Strip below player */}
                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-muted)] px-1">章节导航</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {source.video.chapters.map((ch, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setVideoTime(ch.startSec)}
                        className="text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-start gap-2 transition cursor-pointer"
                      >
                        <span className="font-mono-code text-[var(--accent)] shrink-0">
                          {formatSeconds(ch.startSec)}
                        </span>
                        <span className="leading-snug">{ch.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={`${rightRailOpen ? '2xl:col-span-6' : 'xl:col-span-6'} rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">时间戳转录</h2>
                  <span className="text-xs text-[var(--text-muted)]">
                    {source.parseStatus === 'partial' ? '前半段可用' : '完整转录'}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {source.video.transcript.map((item) => {
                    const active = videoTime >= item.startSec && videoTime <= item.endSec;
                    const tsLabel = `${formatSeconds(item.startSec)}–${formatSeconds(item.endSec)}`;
                    return (
                      <div
                        key={item.id}
                        onMouseUp={() => {
                          const sel = window.getSelection()?.toString().trim();
                          if (sel && sel.length >= 4) {
                            captureAnchorFromBlock(
                              'timestamp',
                              formatSeconds(item.startSec),
                              `${tsLabel} · 转录片段`,
                              item.text
                            );
                          }
                        }}
                        className={`group py-4 px-3 -mx-3 rounded-xl transition ${
                          active ? 'bg-[var(--accent-soft)]/55' : 'hover:bg-[var(--bg-subtle)]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <button
                            type="button"
                            onClick={() => setVideoTime(item.startSec)}
                            className="text-xs font-mono-code font-medium text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            ▶ {tsLabel} {item.speaker ? `· ${item.speaker}` : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              captureAnchorFromBlock(
                                'timestamp',
                                formatSeconds(item.startSec),
                                `${tsLabel} · 转录片段`,
                                item.text
                              )
                            }
                            className="opacity-0 group-hover:opacity-100 text-xs text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                          >
                            <Highlighter className="w-3.5 h-3.5" />
                            选段摘录 / 提问
                          </button>
                        </div>
                        <p className="text-[15.5px] leading-[1.85]">
                          {renderHighlightedQuoteStyle(item.text)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Web / Document Clean Reader */}
          {(source.type === 'web' || source.type === 'doc') && source.sections && (
            <article
              style={proseSizeStyle}
              className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-7 py-8 sm:px-11 sm:py-10 shadow-[var(--shadow-sm)] reader-prose"
            >
              {source.sections.map((sec, sIdx) => (
                <section
                  key={sec.id}
                  id={`reader-sec-${sec.id}`}
                  onClick={() =>
                    recordSourceProgress(source.id, {
                      sectionId: sec.id,
                      locatorLabel: `网页文章 · 读至 ${sec.heading.slice(0, 26)}`,
                      progressPercent: Math.round(((sIdx + 1) / source.sections!.length) * 100),
                    })
                  }
                  className="mb-6 last:mb-0"
                >
                  <h2 className="first:!mt-0">{sec.heading}</h2>
                  {sec.paragraphs.map((para, idx) => (
                    <div
                      key={para.id}
                      onMouseUp={() => {
                        const sel = window.getSelection()?.toString().trim();
                        if (sel && sel.length >= 4) {
                          captureAnchorFromBlock(
                            'section',
                            `${sec.id}-${idx}`,
                            `${sec.heading} · 第 ${idx + 1} 段`,
                            para.text
                          );
                        }
                      }}
                      className="group relative rounded-lg px-3 -mx-3 py-1.5 hover:bg-[var(--bg-subtle)]/55 transition"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          captureAnchorFromBlock(
                            'section',
                            `${sec.id}-${idx}`,
                            `${sec.heading} · 第 ${idx + 1} 段`,
                            para.text
                          )
                        }
                        className="opacity-0 group-hover:opacity-100 absolute -top-2.5 right-2 px-2.5 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xs text-xs text-[var(--accent)] flex items-center gap-1 transition cursor-pointer"
                      >
                        <Highlighter className="w-3.5 h-3.5" />
                        选段操作
                      </button>
                      <p className="!mb-2">{renderHighlightedQuoteStyle(para.text)}</p>
                    </div>
                  ))}
                </section>
              ))}
            </article>
          )}
        </div>

        {/* Floating Anti-Drift Excerpt Composer */}
        {lockedAnchor && (
          <div className="sticky bottom-5 mx-auto max-w-[700px] px-4 z-30">
            <div className="rounded-2xl bg-[var(--bg-surface)] border-2 border-[var(--accent)] shadow-[var(--shadow-lg)] p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--fact-bg)] text-[var(--fact-text)]">
                      <Lock className="w-3.5 h-3.5" />
                      锚点已锁定：{lockedAnchor.locatorLabel}（v{lockedAnchor.contentVersion}）
                    </span>
                    {viewMovedAwayFromAnchor && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {viewMovedAwayFromAnchor} · 保存仍锚定原位置
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    此时翻页或拖动视频进度，都不会改变原选段定位。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLockedAnchor(null)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <blockquote className="text-sm text-[var(--text-secondary)] border-l-3 border-[var(--accent)] pl-3 py-1 bg-[var(--bg-subtle)]/60 rounded-r line-clamp-2 leading-relaxed">
                “{lockedAnchor.quote}”
              </blockquote>

              <textarea
                rows={2}
                value={hlNote}
                onChange={(e) => setHlNote(e.target.value)}
                placeholder="写下你的批注或思考（可选）…"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    {(['yellow', 'green', 'blue', 'pink'] as HighlightColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHlColor(c)}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          hlColor === c ? 'ring-2 ring-[var(--accent)]' : 'border-[var(--border-strong)]'
                        }`}
                        style={{ backgroundColor: `var(--hl-${c})` }}
                      />
                    ))}
                  </div>
                  <select
                    value={hlDest}
                    onChange={(e) => setHlDest(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    <option value="annotation_only">仅保留为来源批注</option>
                    <option value="append_note">追加到已有笔记</option>
                    <option value="new_note">新建一篇笔记草稿</option>
                  </select>
                  {hlDest === 'append_note' && (
                    <select
                      value={targetNoteId}
                      onChange={(e) => setTargetNoteId(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] max-w-[190px]"
                    >
                      {state.notes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSaveLockedExcerpt}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  确认保存（锚定 {lockedAnchor.locatorValue}）
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Unified Collapsible & Resizable Contextual Right Rail (概览 | 批注 | AI | 讨论) — NEVER 4 columns! */}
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
                { id: 'preview', label: '概览' },
                { id: 'highlights', label: `批注 (${sourceHighlights.length})` },
                { id: 'ai', label: 'AI' },
                { id: 'discussion', label: '讨论' },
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
              title="收起右栏"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {rightTab === 'ai' ? (
            <div className="flex-1 min-h-0">
              <ContextAiPane
                defaultContextType="source"
                defaultContextId={source.id}
              />
            </div>
          ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
            {rightTab === 'preview' && (
              <>
                {/* Proactive Overlap / Complement / Conflict with Existing Notes (Item ⑤!) */}
                {sourceRelations.length > 0 && (
                  <section className="space-y-3 rounded-2xl bg-[var(--bg-app)] border border-[var(--border-subtle)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                        <GitCompare className="w-3.5 h-3.5 text-[var(--accent)]" />
                        与你旧笔记的关联对比（{sourceRelations.length}）
                      </h3>
                      <span className="text-[11px] text-[var(--text-muted)]">主动提示 · 可核验</span>
                    </div>
                    <div className="space-y-3">
                      {sourceRelations.map((r) => {
                        const isTargetNote = r.targetType === 'note';
                        const otherId = r.fromSourceId === source.id ? r.targetId : r.fromSourceId;
                        const otherTitle = isTargetNote
                          ? state.notes.find((n) => n.id === otherId)?.title
                          : state.sources.find((s) => s.id === otherId)?.title;
                        return (
                          <div
                            key={r.id}
                            className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <RelationTypeBadge type={r.relationType} />
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {r.status === 'confirmed' ? '已确认' : '待确认'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                isTargetNote
                                  ? navigate({ view: 'notes', entityId: otherId })
                                  : navigate({ view: 'reader', entityId: otherId })
                              }
                              className="text-left text-xs font-semibold hover:text-[var(--accent)] hover:underline block cursor-pointer leading-snug"
                            >
                              {isTargetNote ? '📝 旧笔记：' : '📄 库内资料：'}
                              {otherTitle || '关联项'}
                            </button>
                            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                              {r.reason}
                            </p>
                            {r.sourceQuote && (
                              <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] leading-relaxed">
                                <span className="font-medium text-[var(--text-primary)]">
                                  证据（{r.sourceLocator || r.evidence}）：
                                </span>
                                “{r.sourceQuote.slice(0, 88)}
                                {r.sourceQuote.length > 88 ? '…' : ''}”
                              </div>
                            )}
                            {/* 4 Direct Actions: View, Compare, Ask AI, Generate Supplement Draft */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setCompareRelation(r)}
                                className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
                              >
                                <Columns2 className="w-3 h-3 text-[var(--accent)]" />
                                对照比较
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAskAboutRelation(r)}
                                className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" />
                                问 AI
                              </button>
                              <button
                                type="button"
                                onClick={() => generateSupplementDraftFromComparison(r.id)}
                                className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--fact-bg)] text-[var(--fact-text)] flex items-center gap-1 cursor-pointer"
                              >
                                <FilePlus2 className="w-3 h-3" />
                                生成补充草稿
                              </button>
                              {r.status === 'suggested' && (
                                <button
                                  type="button"
                                  onClick={() => updateRelationStatus(r.id, 'confirmed')}
                                  className="px-2 py-1 rounded-md text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  确认
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {!source.preview ? (
                  <div className="text-sm text-[var(--text-muted)] py-8 text-center">
                    {source.aiStatus === 'analyzing'
                      ? '正在异步生成 AI 两层预览与阅读价值评估…'
                      : '暂无可用的 AI 预览内容。'}
                  </div>
                ) : (
                  <>
                    <section className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                        快速概览
                      </h3>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {source.preview.overview.summary}
                      </p>
                      <ul className="space-y-2 text-sm text-[var(--text-primary)] list-disc pl-4">
                        {source.preview.overview.takeaways.map((tk, i) => (
                          <li key={i} className="leading-relaxed">
                            {tk}
                          </li>
                        ))}
                      </ul>
                    </section>

                    {source.preview.valueAssessment && (
                      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                        <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                          学习与阅读价值评估
                        </h3>
                        <div className="p-3.5 rounded-xl bg-[var(--accent-soft)]/70 space-y-1">
                          <div className="text-sm font-semibold text-[var(--accent)]">
                            {source.preview.valueAssessment.recommendationLabel}
                          </div>
                          {source.preview.valueAssessment.selectiveSections && (
                            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                              {source.preview.valueAssessment.selectiveSections}
                            </p>
                          )}
                        </div>
                        <div className="space-y-2.5 text-sm leading-relaxed">
                          <div>
                            <span className="font-medium">与你的知识库关系：</span>
                            <span className="text-[var(--text-secondary)]">
                              {source.preview.valueAssessment.libraryRelation}
                            </span>
                          </div>
                          <div>
                            <span className="font-medium">深度与前置：</span>
                            <span className="text-[var(--text-secondary)]">
                              {source.preview.valueAssessment.prerequisites}
                            </span>
                          </div>
                        </div>
                      </section>
                    )}
                  </>
                )}
              </>
            )}

            {rightTab === 'highlights' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                {sourceHighlights.length === 0 ? (
                  <div className="text-center py-10 text-sm text-[var(--text-muted)]">
                    还没有高亮或批注。在左侧划词或点击段落「选段操作」即可添加。
                  </div>
                ) : (
                  sourceHighlights.map((h) => (
                    <div key={h.id} className="py-4 first:pt-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (h.anchor.locatorType === 'pdf_page') {
                              const num = Number(h.anchor.locatorValue.replace('p.', ''));
                              if (num) setPdfPage(num);
                            } else if (h.anchor.locatorType === 'timestamp') {
                              const [m, s] = h.anchor.locatorValue.split(':').map(Number);
                              setVideoTime((m || 0) * 60 + (s || 0));
                            }
                          }}
                          className="text-xs font-mono-code font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          📍 {h.anchor.locatorLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteHighlight(h.id)}
                          className="text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <blockquote
                        style={{ backgroundColor: `var(--hl-${h.color})` }}
                        className="text-sm px-3 py-2 rounded-lg leading-relaxed"
                      >
                        “{h.anchor.quote}”
                      </blockquote>
                      {h.noteText && (
                        <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                          {h.noteText}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>{h.createdAt}</span>
                        {h.linkedNoteId && (
                          <button
                            type="button"
                            onClick={() => navigate({ view: 'notes', entityId: h.linkedNoteId })}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            查看关联笔记 →
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {rightTab === 'discussion' && (
              <div className="space-y-3 text-sm leading-relaxed">
                <div className="flex items-center gap-2 font-semibold">
                  <MessageCircle className="w-4 h-4 text-[var(--accent)]" />
                  社区讨论洞察（后续扩展模块 · 6.1）
                </div>
                <p className="text-[var(--text-secondary)]">
                  作为理解原文的参考与发散视角，不替代正文事实，也不默认混入普通搜索。正式扩展时将提供：
                </p>
                <ul className="text-[var(--text-secondary)] list-disc pl-5 space-y-1.5 text-sm">
                  <li>仅经官方授权渠道或用户合法导入评论快照（绝不绕过反爬/登录）</li>
                  <li>三档分析模式：快速分析 / 智能精选 / 全量深入</li>
                  <li>执行前展示 Token 与耗时预算，超预算暂停待确认</li>
                  <li>每条社区洞察回链原评论，未验证纠错标为「待核验」</li>
                </ul>
              </div>
            )}
          </div>
          )}
        </aside>
      )}

      {/* Side-by-Side Evidence Comparison Modal (New Source vs Existing Note/Source) */}
      {compareRelation && (() => {
        const isTargetNote = compareRelation.targetType === 'note';
        const otherId =
          compareRelation.fromSourceId === source.id
            ? compareRelation.targetId
            : compareRelation.fromSourceId;
        const otherTitle = isTargetNote
          ? state.notes.find((n) => n.id === otherId)?.title
          : state.sources.find((s) => s.id === otherId)?.title;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
            onClick={() => setCompareRelation(null)}
          >
            <div
              className="w-full max-w-[740px] max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-5 sm:p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <RelationTypeBadge type={compareRelation.relationType} />
                    <span className="text-xs text-[var(--text-muted)]">
                      可核验证据对照（原型模拟）
                    </span>
                  </div>
                  <h3 className="text-base font-semibold">
                    当前新资料 ↔ {otherTitle || '已有笔记'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCompareRelation(null)}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-subtle)]/70 rounded-xl p-3.5">
                {compareRelation.reason}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-2">
                  <div className="text-xs font-semibold text-[var(--accent)]">
                    当前阅读资料 · {compareRelation.sourceLocator || '原文位置'}
                  </div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    {source.title}
                  </div>
                  <blockquote className="text-sm leading-relaxed bg-[var(--hl-yellow)]/40 rounded-lg p-3 border border-[var(--border-subtle)]">
                    “{compareRelation.sourceQuote || compareRelation.evidence}”
                  </blockquote>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-2">
                  <div className="text-xs font-semibold text-[var(--fact-text)]">
                    {isTargetNote ? '你的旧笔记' : '库内关联资料'} ·{' '}
                    {compareRelation.targetLocator || '已有记录'}
                  </div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    {otherTitle || '已有笔记'}
                  </div>
                  <blockquote className="text-sm leading-relaxed bg-[var(--fact-bg)]/55 rounded-lg p-3 border border-[var(--fact-border)]">
                    “{compareRelation.targetQuote || compareRelation.evidence}”
                  </blockquote>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setCompareRelation(null);
                    if (isTargetNote) {
                      navigate({ view: 'notes', entityId: otherId });
                    } else {
                      navigate({ view: 'reader', entityId: otherId });
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  打开{isTargetNote ? '原笔记' : '原资料'}查看
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAskAboutRelation(compareRelation)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    向 AI 追问差异
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rid = compareRelation.id;
                      setCompareRelation(null);
                      generateSupplementDraftFromComparison(rid);
                    }}
                    className="btn-ink px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    生成补充草稿
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
