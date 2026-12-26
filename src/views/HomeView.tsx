import React, { useState } from 'react';
import {
  Inbox,
  FileText,
  Bot,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
  Sparkles,
  Link2,
  Send,
  PlayCircle,
  BookOpen,
  FileEdit,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { SourceCoverThumb, TopicIconBadge } from '../components/ui/VisualIcons';
import {
  getDescendantTopicIds,
  getTopicMemberNotes,
  getTopicMemberSources,
} from '../utils/helpers';
import { RecentActivityItem } from '../domain/types';

export const HomeView: React.FC = () => {
  const {
    state,
    inboxSources,
    activeSources,
    navigate,
    openImportModal,
    importSources,
    createConversation,
    pushToast,
  } = useKnowvia();

  const [omniInput, setOmniInput] = useState('');

  const runningTasks = state.tasks.filter((t) => t.status === 'running');
  const reviewTasks = state.tasks.filter((t) => t.status === 'completed' && !t.savedAsNoteId);
  const rootTopics = state.topics.filter((t) => t.parentId === null);

  const isUrlInput = /^https?:\/\//i.test(omniInput.trim());

  const handleOmniSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = omniInput.trim();
    if (!val) return;
    if (/^https?:\/\//i.test(val)) {
      const type = val.toLowerCase().endsWith('.pdf')
        ? 'pdf'
        : val.toLowerCase().includes('bilibili')
        ? 'video'
        : 'web';
      const res = importSources([{ url: val, type }], [], []);
      setOmniInput('');
      if (res.duplicates.length > 0) {
        pushToast({
          kind: 'warning',
          title: '该链接已在你的资料库中，已自动复用原条目',
          actionLabel: '打开原资料',
          onAction: () =>
            navigate({ view: 'reader', entityId: res.duplicates[0].existingSource.id }),
        });
      } else {
        pushToast({
          kind: 'success',
          title: '已收集进收件箱，后台正在解析（原型模拟）',
          actionLabel: '去收件箱',
          onAction: () => navigate({ view: 'inbox' }),
        });
      }
    } else {
      createConversation({
        contextType: 'global',
        title: val.slice(0, 24),
        scope: 'hybrid',
        initialMessage: { text: val, anchor: null },
      });
      setOmniInput('');
      navigate({ view: 'chat' });
    }
  };

  const handleResumeActivity = (act: RecentActivityItem) => {
    if (act.kind === 'note') {
      navigate({ view: 'notes', entityId: act.targetId });
    } else {
      navigate({
        view: 'reader',
        entityId: act.targetId,
        readerPage: act.pdfPage,
        readerTimestamp: act.videoSec,
        readerSectionId: act.sectionId,
      });
    }
  };

  const validActivities = state.recentActivities
    .filter((act) =>
      act.kind === 'note'
        ? state.notes.some((n) => n.id === act.targetId)
        : activeSources.some((s) => s.id === act.targetId)
    )
    .map((act) => {
      // Item 01 & 02: Always reflect the live formal version/title on Home (never stale version or unsaved workingDraft!)
      if (act.kind !== 'note') return act;
      const note = state.notes.find((n) => n.id === act.targetId);
      if (!note) return act;
      return {
        ...act,
        title: note.title,
        locatorLabel:
          note.status === 'formal'
            ? `正式笔记 v${note.currentVersion}`
            : `笔记草稿${note.citations?.length ? ` · 含 ${note.citations.length} 处可核验引用` : ''}`,
      };
    })
    .slice(0, 4);

  const primaryResume = validActivities[0];
  const secondaryResumes = validActivities.slice(1);

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-9 space-y-8">
      {/* Greeting + Omni-Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-[26px] font-semibold tracking-tight">
              晚上好，{state.user.name}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              接续上次阅读位置，或直接向你的个人知识库提问、粘贴链接收集
            </p>
          </div>
          <button
            type="button"
            onClick={() => openImportModal(null)}
            className="btn-ink px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 shadow-[var(--shadow-sm)] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            导入资料
          </button>
        </div>

        <form
          onSubmit={handleOmniSubmit}
          className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus-within:border-[var(--border-strong)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2.5 sm:gap-3"
        >
          <div className="w-8 h-8 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            {isUrlInput ? (
              <Link2 className="w-4 h-4 text-[var(--accent)]" />
            ) : (
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            )}
          </div>
          <input
            value={omniInput}
            onChange={(e) => setOmniInput(e.target.value)}
            placeholder="提问知识库（如：Anthropic checkpoints 机制），或粘贴链接收集…"
            className="flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] focus:outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            disabled={!omniInput.trim()}
            className="btn-ink px-3.5 py-1.5 rounded-xl text-xs font-medium disabled:opacity-30 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {isUrlInput ? (
              <>
                <Plus className="w-3.5 h-3.5" />
                收集
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                提问
              </>
            )}
          </button>
        </form>
      </section>

      {/* PRIMARY FOCUS: Continue Learning (Restores exact page / video sec / section / draft!) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <PlayCircle className="w-4 h-4 text-[var(--accent)]" />
            继续学习
          </h2>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <button
              type="button"
              onClick={() => navigate({ view: 'sources' })}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              资料库 ({activeSources.length})
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => navigate({ view: 'notes' })}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              笔记库 ({state.notes.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Primary Resume Card (Dominant visual weight) */}
          {primaryResume && (() => {
            const src =
              primaryResume.kind === 'source'
                ? activeSources.find((s) => s.id === primaryResume.targetId)
                : null;
            const note =
              primaryResume.kind === 'note'
                ? state.notes.find((n) => n.id === primaryResume.targetId)
                : null;
            return (
              <button
                type="button"
                onClick={() => handleResumeActivity(primaryResume)}
                className="lg:col-span-6 text-left p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-md)] transition flex flex-col justify-between gap-4 group cursor-pointer"
              >
                <div className="flex items-start gap-4">
                  {src ? (
                    <SourceCoverThumb source={src} variant="compact" />
                  ) : (
                    <div className="w-[76px] h-[54px] rounded-xl bg-[var(--infer-bg)] text-[var(--infer-text)] flex items-center justify-center shrink-0 border border-[var(--infer-border)]">
                      <FileEdit className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                        最近打开 · {primaryResume.updatedAt}
                      </span>
                      {note && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--infer-bg)] text-[var(--infer-text)]">
                          {note.status === 'formal' ? `正式 v${note.currentVersion}` : '草稿'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold leading-snug group-hover:text-[var(--accent)] transition">
                      {primaryResume.title}
                    </h3>
                    <div className="text-xs text-[var(--text-secondary)] font-medium">
                      {primaryResume.locatorLabel}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  {typeof primaryResume.progressPercent === 'number' && (
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${primaryResume.progressPercent}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono-code text-[var(--text-muted)]">
                        {primaryResume.progressPercent}%
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)] truncate">
                      {src?.preview?.valueAssessment?.recommendationLabel ||
                        '点击直达上次停留位置继续'}
                    </span>
                    <span className="text-[var(--accent)] font-medium flex items-center gap-1 shrink-0">
                      继续阅读
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })()}

          {/* Secondary Recent Activities List (Article section, Video timestamp, Note draft) */}
          <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden flex flex-col justify-between">
            {secondaryResumes.map((act) => {
              const src =
                act.kind === 'source'
                  ? activeSources.find((s) => s.id === act.targetId)
                  : null;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleResumeActivity(act)}
                  className="w-full text-left px-4 py-3.5 hover:bg-[var(--bg-subtle)]/60 transition flex items-center justify-between gap-3 group cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {src ? (
                      <div className="w-9 h-9 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-[var(--infer-bg)] text-[var(--infer-text)] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium leading-snug truncate group-hover:text-[var(--accent)] transition">
                        {act.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] mt-0.5">
                        <span className="text-[var(--text-secondary)]">{act.locatorLabel}</span>
                        <span>·</span>
                        <span>{act.updatedAt}</span>
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECONDARY COMPACT QUEUES: 待整理 / 待审阅 / 进行中 */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          待处理与进行中
        </h2>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 overflow-hidden">
          <button
            type="button"
            onClick={() => navigate({ view: 'inbox' })}
            className="text-left px-4 py-3.5 hover:bg-[var(--bg-subtle)]/60 transition flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <Inbox className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span>待整理</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] tabular-nums">
                    {inboxSources.length}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {inboxSources[0]?.title || '收件箱已清空'}
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              reviewTasks[0]
                ? navigate({ view: 'task_detail', entityId: reviewTasks[0].id })
                : navigate({ view: 'tasks' })
            }
            className="text-left px-4 py-3.5 hover:bg-[var(--bg-subtle)]/60 transition flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[var(--fact-bg)] text-[var(--fact-text)] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span>待审阅</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-[var(--fact-bg)] text-[var(--fact-text)] text-[11px] tabular-nums">
                    {reviewTasks.length}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {reviewTasks[0]?.title || '暂无待审阅研究草稿'}
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              runningTasks[0]
                ? navigate({ view: 'task_detail', entityId: runningTasks[0].id })
                : navigate({ view: 'tasks' })
            }
            className="text-left px-4 py-3.5 hover:bg-[var(--bg-subtle)]/60 transition flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[var(--synth-bg)] text-[var(--synth-text)] flex items-center justify-center shrink-0">
                {runningTasks.length > 0 ? (
                  <Clock className="w-4 h-4 animate-soft-pulse" />
                ) : (
                  <Bot className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span>进行中</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-[var(--synth-bg)] text-[var(--synth-text)] text-[11px] tabular-nums">
                    {runningTasks.length}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {runningTasks[0]?.title || '当前无后台运行任务'}
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          </button>
        </div>
      </section>

      {/* RECENTLY ACTIVE TOPICS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            最近活跃专题
          </h2>
          <button
            type="button"
            onClick={() => navigate({ view: 'topics' })}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            全部专题 ({state.topics.length}) →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {rootTopics.map((tp) => {
            const descIds = getDescendantTopicIds(tp.id, state.topics);
            const subCount = descIds.length - 1;
            const srcCount = getTopicMemberSources(state.sources, state.topics, tp.id, true).length;
            const noteCount = getTopicMemberNotes(state.notes, state.topics, tp.id, true).length;

            return (
              <button
                key={tp.id}
                type="button"
                onClick={() => navigate({ view: 'topic', entityId: tp.id })}
                className="text-left p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-sm)] transition flex items-start gap-3 cursor-pointer"
              >
                <TopicIconBadge icon={tp.icon} accent={tp.accent} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate">{tp.name}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {subCount > 0 ? `${subCount} 子专题 · ` : ''}
                    {srcCount} 资料 · {noteCount} 笔记
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
