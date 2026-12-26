import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  FolderInput,
  RefreshCw,
  FileEdit,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  Inbox as InboxIcon,
  Plus,
  Trash2,
  X,
  BookOpen,
  Tag,
  ChevronLeft,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { ParseStatusBadge, AiStatusBadge } from '../components/ui/Badges';
import { SourceIconTile, SourceCoverThumb } from '../components/ui/VisualIcons';
import { getTopicPathLabel } from '../utils/helpers';

type InboxFilter = 'all' | 'processing' | 'ready' | 'partial' | 'failed';

export const InboxView: React.FC = () => {
  const {
    state,
    inboxSources,
    navigate,
    openImportModal,
    organizeSources,
    retryParseSource,
    supplyManualContent,
    softDeleteSource,
  } = useKnowvia();

  const [filter, setFilter] = useState<InboxFilter>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusedId, setFocusedId] = useState<string>(inboxSources[0]?.id || '');
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [itemTopicDraft, setItemTopicDraft] = useState<Record<string, string>>({});
  const [manualModalSourceId, setManualModalSourceId] = useState<string | null>(null);
  const [manualContent, setManualContent] = useState('');
  const [batchAiConfirmOpen, setBatchAiConfirmOpen] = useState(false);
  const [batchTopicTarget, setBatchTopicTarget] = useState<string>('');

  const filteredSources = useMemo(() => {
    return inboxSources.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'processing')
        return s.parseStatus === 'parsing' || s.aiStatus === 'queued' || s.aiStatus === 'analyzing';
      if (filter === 'ready') return s.parseStatus === 'parsed' && s.aiStatus === 'ready';
      if (filter === 'partial') return s.parseStatus === 'partial';
      if (filter === 'failed') return s.parseStatus === 'failed' || s.aiStatus === 'failed';
      return true;
    });
  }, [inboxSources, filter]);

  useEffect(() => {
    if (!filteredSources.some((s) => s.id === focusedId)) {
      setFocusedId(filteredSources[0]?.id || '');
    }
  }, [filteredSources, focusedId]);

  const focusedSource = filteredSources.find((s) => s.id === focusedId) || filteredSources[0];

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => inboxSources.some((s) => s.id === id)),
    [selectedIds, inboxSources]
  );

  const visibleSelectedIds = useMemo(
    () => validSelectedIds.filter((id) => filteredSources.some((s) => s.id === id)),
    [validSelectedIds, filteredSources]
  );

  const hiddenSelectedCount = validSelectedIds.length - visibleSelectedIds.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredSources.map((s) => s.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => validSelectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const counts = useMemo(
    () => ({
      all: inboxSources.length,
      processing: inboxSources.filter(
        (s) => s.parseStatus === 'parsing' || s.aiStatus === 'queued' || s.aiStatus === 'analyzing'
      ).length,
      ready: inboxSources.filter((s) => s.parseStatus === 'parsed' && s.aiStatus === 'ready').length,
      partial: inboxSources.filter((s) => s.parseStatus === 'partial').length,
      failed: inboxSources.filter((s) => s.parseStatus === 'failed' || s.aiStatus === 'failed').length,
    }),
    [inboxSources]
  );

  const filterTabs: Array<{ id: InboxFilter; label: string; count: number }> = [
    { id: 'all', label: '全部', count: counts.all },
    { id: 'ready', label: '已就绪', count: counts.ready },
    { id: 'processing', label: '处理中', count: counts.processing },
    { id: 'partial', label: '部分可用', count: counts.partial },
    { id: 'failed', label: '失败', count: counts.failed },
  ];

  const getEffectiveTopicId = (sourceId: string, recommendedTopicIds: string[], topicIds: string[]) => {
    if (itemTopicDraft[sourceId] !== undefined) return itemTopicDraft[sourceId];
    if (topicIds.length > 0) return topicIds[0];
    if (recommendedTopicIds.length > 0) return recommendedTopicIds[0];
    return '';
  };

  const focusedTopicId = focusedSource
    ? getEffectiveTopicId(
        focusedSource.id,
        focusedSource.recommendedTopicIds,
        focusedSource.topicIds
      )
    : '';
  const focusedTopic = state.topics.find((t) => t.id === focusedTopicId);

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden bg-[var(--bg-app)]">
      {/* Top Filter & Batch Selection Strip */}
      <div className="px-5 sm:px-6 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 cursor-pointer ${
                filter === tab.id
                  ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="opacity-75">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {filteredSources.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={
                  filteredSources.length > 0 &&
                  filteredSources.every((s) => validSelectedIds.includes(s.id))
                }
                onChange={toggleSelectAllVisible}
                className="w-4 h-4 rounded accent-[var(--accent)]"
              />
              全选当前 ({filteredSources.length})
            </label>
          )}
          <button
            type="button"
            onClick={() => openImportModal(null)}
            className="btn-ink px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            导入资料
          </button>
        </div>
      </div>

      {/* Hidden Selection Protection Banner */}
      {hiddenSelectedCount > 0 && (
        <div className="px-6 py-2.5 bg-[var(--infer-bg)] border-b border-[var(--infer-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[var(--infer-text)] font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              已勾选 {validSelectedIds.length} 条，其中 {hiddenSelectedCount}{' '}
              条被当前筛选隐藏，批量操作不会作用于隐藏项。
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(visibleSelectedIds)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer"
            >
              仅保留可见 ({visibleSelectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              清除选择
            </button>
          </div>
        </div>
      )}

      {/* Master-Detail Split Body (Fluid full-width on desktop!) */}
      {filteredSources.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center space-y-2.5 max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-[var(--bg-subtle)] flex items-center justify-center mx-auto text-[var(--text-muted)]">
              <InboxIcon className="w-6 h-6" />
            </div>
            <div className="text-base font-semibold">
              {inboxSources.length === 0 ? '收件箱已清空' : '当前筛选暂无条目'}
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              {inboxSources.length === 0
                ? '所有资料均已确认整理，可随时导入新内容。'
                : '切换筛选查看其他待整理资料。'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* LEFT LIST PANE (Split from md: 768px+; smooth mobile switch on < md!) */}
          <div
            className={`${
              mobileShowDetail ? 'hidden md:block' : 'block'
            } w-full md:w-[330px] lg:w-[380px] xl:w-[430px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-y-auto divide-y divide-[var(--border-subtle)] pb-24`}
          >
            {filteredSources.map((s) => {
              const checked = validSelectedIds.includes(s.id);
              const isFocused = focusedSource?.id === s.id;
              const isAbnormal = s.parseStatus !== 'parsed' || s.aiStatus !== 'ready';
              const recTopicName = s.recommendedTopicIds[0]
                ? state.topics.find((t) => t.id === s.recommendedTopicIds[0])?.name
                : null;

              return (
                <div
                  key={s.id}
                  onClick={() => {
                    setFocusedId(s.id);
                    setMobileShowDetail(true);
                  }}
                  className={`p-4 transition cursor-pointer flex items-start gap-3 ${
                    isFocused
                      ? 'bg-[var(--bg-active)]/75 border-l-3 border-l-[var(--accent)]'
                      : 'hover:bg-[var(--bg-subtle)]/55 border-l-3 border-l-transparent'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelect(s.id)}
                    className="mt-1.5 w-4 h-4 rounded accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                  <SourceIconTile type={s.type} size="sm" />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-[14.5px] font-semibold leading-snug">
                      {s.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <span>{s.domain}</span>
                      {isAbnormal ? (
                        <ParseStatusBadge status={s.parseStatus} />
                      ) : recTopicName ? (
                        <span className="px-2 py-0.2 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          建议 → {recTopicName}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RIGHT FLUID INSTANT PREVIEW & ORGANIZE PANE (Visible from md: 768px+, or full view on mobile!) */}
          {focusedSource && (
            <div
              className={`${
                mobileShowDetail ? 'flex' : 'hidden md:flex'
              } flex-1 min-w-0 flex-col h-full overflow-hidden bg-[var(--bg-app)]`}
            >
              <div className="md:hidden px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="text-xs font-medium text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  返回收件箱列表
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 lg:px-10 py-7">
                <div className="max-w-[780px] mx-auto space-y-6">
                  {/* Item Header with Visual Cover */}
                  <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                    <SourceCoverThumb source={focusedSource} variant="compact" />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <ParseStatusBadge status={focusedSource.parseStatus} />
                        <AiStatusBadge status={focusedSource.aiStatus} />
                        <span className="text-[var(--text-muted)]">
                          {focusedSource.domain} · {focusedSource.importedAt}
                        </span>
                      </div>
                      <h2 className="text-xl font-semibold tracking-tight leading-snug">
                        {focusedSource.title}
                      </h2>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate({ view: 'reader', entityId: focusedSource.id })}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] flex items-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          打开完整阅读器
                        </button>
                        <a
                          href={focusedSource.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          访问原站
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Error / Partial Recovery Card */}
                  {(focusedSource.parseError || focusedSource.aiError) && (
                    <div className="rounded-2xl bg-[var(--danger-bg)]/55 border border-[var(--danger-border)] p-5 space-y-3">
                      <div className="text-sm text-[var(--danger-text)] leading-relaxed">
                        {focusedSource.parseError || focusedSource.aiError}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => retryParseSource(focusedSource.id)}
                          className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          重试解析
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setManualModalSourceId(focusedSource.id);
                            setManualContent(
                              '【示例合法摘录】针对 HFrEF 住院后稳定患者，UpToDate 临床实践建议在 2–4 周内逐步覆盖四联基石药物；对于基线收缩压 <100 mmHg 且伴体位性头晕的高龄患者，优先保持 SGLT2i 与小剂量 MRA，待容量稳定后再小剂量试探 ARNI。'
                            );
                          }}
                          className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          手动补充正文
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Rich Two-Layer AI Preview */}
                  {focusedSource.preview && (
                    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-[var(--shadow-sm)] space-y-5">
                      {focusedSource.preview.valueAssessment && (
                        <div className="rounded-xl bg-[var(--accent-soft)]/70 p-4 space-y-1.5">
                          <div className="text-sm font-semibold text-[var(--accent)] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4" />
                            {focusedSource.preview.valueAssessment.recommendationLabel}
                          </div>
                          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                            {focusedSource.preview.valueAssessment.libraryRelation}
                          </p>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                          内容摘要
                        </div>
                        <p className="text-[15px] leading-[1.85] text-[var(--text-primary)]">
                          {focusedSource.preview.overview.summary}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                          核心要点
                        </div>
                        <ul className="space-y-2 text-[14.5px] list-disc pl-5 text-[var(--text-secondary)]">
                          {focusedSource.preview.overview.takeaways.map((tk, i) => (
                            <li key={i} className="leading-relaxed">
                              {tk}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Clean Organize Action Dock */}
              <div className="px-8 xl:px-12 py-4 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] shrink-0">
                <div className="max-w-[780px] mx-auto flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label="选择目标专题"
                      value={focusedTopicId}
                      onChange={(e) =>
                        setItemTopicDraft((prev) => ({
                          ...prev,
                          [focusedSource.id]: e.target.value,
                        }))
                      }
                      className="px-3 py-2 rounded-xl text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">暂不指定专题</option>
                      {state.topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {getTopicPathLabel(t.id, state.topics)}
                        </option>
                      ))}
                    </select>

                    {focusedSource.recommendedTags.map((tg) => (
                      <span
                        key={tg}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                      >
                        <Tag className="w-3 h-3" />
                        {tg}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => softDeleteSource(focusedSource.id)}
                      title="移至回收站"
                      className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => organizeSources([focusedSource.id], [], [], 'unclassified')}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      无需分类，完成整理
                    </button>
                    <button
                      type="button"
                      disabled={!focusedTopicId}
                      onClick={() => {
                        organizeSources(
                          [focusedSource.id],
                          [focusedTopicId],
                          focusedSource.recommendedTags,
                          'assign'
                        );
                        setMobileShowDetail(false);
                      }}
                      className="btn-ink px-4 py-2 rounded-xl text-sm font-medium disabled:opacity-35 flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {focusedTopic ? `移入「${focusedTopic.name}」并整理` : '请选择专题'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Batch Action Bar */}
      {visibleSelectedIds.length > 0 && hiddenSelectedCount === 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[var(--shadow-lg)] rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 max-w-[92vw]">
          <span className="text-sm font-semibold text-[var(--accent)]">
            已选中 {visibleSelectedIds.length} 条
          </span>
          <div className="h-4 w-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => setBatchAiConfirmOpen(true)}
            className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            确认 AI 推荐分类
          </button>

          <div className="flex items-center gap-1.5">
            <select
              value={batchTopicTarget}
              onChange={(e) => setBatchTopicTarget(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            >
              <option value="">移入指定专题…</option>
              {state.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {batchTopicTarget && (
              <button
                type="button"
                onClick={() => {
                  organizeSources(visibleSelectedIds, [batchTopicTarget], [], 'assign');
                  setSelectedIds([]);
                  setBatchTopicTarget('');
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-active)] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5" />
                移入
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              organizeSources(visibleSelectedIds, [], [], 'unclassified');
              setSelectedIds([]);
            }}
            className="px-3 py-1.5 rounded-xl text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            无需分类，批量整理
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Batch AI Confirmation Modal */}
      {batchAiConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setBatchAiConfirmOpen(false)}
        >
          <div
            className="w-full max-w-[540px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">
              确认批量整理（{visibleSelectedIds.length} 条）
            </h3>
            <div className="max-h-[280px] overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl">
              {visibleSelectedIds.map((id) => {
                const s = inboxSources.find((x) => x.id === id);
                if (!s) return null;
                const recNames = s.recommendedTopicIds
                  .map((tid) => state.topics.find((t) => t.id === tid)?.name)
                  .filter(Boolean);
                return (
                  <div key={id} className="p-3 text-sm flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{s.title}</span>
                    <span className="shrink-0 px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs">
                      → {recNames.join(' / ') || '暂不分类'}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchAiConfirmOpen(false)}
                className="px-3.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  organizeSources(visibleSelectedIds, undefined, undefined, 'ai_recommended');
                  setSelectedIds([]);
                  setBatchAiConfirmOpen(false);
                }}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--accent)] text-white cursor-pointer"
              >
                确认整理 ({visibleSelectedIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Supply Content Modal */}
      {manualModalSourceId && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setManualModalSourceId(null)}
        >
          <div
            className="w-full max-w-[560px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">补充正文内容</h3>
            <textarea
              rows={6}
              value={manualContent}
              onChange={(e) => setManualContent(e.target.value)}
              className="w-full p-3.5 rounded-xl text-sm leading-relaxed bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualModalSourceId(null)}
                className="px-3.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  supplyManualContent(manualModalSourceId, manualContent);
                  setManualModalSourceId(null);
                }}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--accent)] text-white cursor-pointer"
              >
                保存并分析
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
