import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Play,
  Send,
  FileEdit,
  Save,
  BookOpen,
  FileText,
  Globe,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Brain,
  Wrench,
  FastForward,
  Plus,
  X,
  RefreshCw,
  PanelLeft,
  PanelRightOpen,
  PanelRightClose,
  ChevronDown,
  ChevronUp,
  Filter,
  Lock,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { ProvenanceBadge } from '../components/ui/Badges';
import { ContextAiPane } from '../components/ContextAiPane';
import { EvidenceCitation, ProvenanceType, AgentScope, ModelTier } from '../domain/types';
import { genId } from '../utils/helpers';

export const TaskDetailView: React.FC<{ taskId: string }> = ({ taskId }) => {
  const {
    state,
    navigate,
    setActiveConversationId,
    contextRailSignal,
    updateTaskPlan,
    startResearchTask,
    advanceRunningTaskStep,
    addTaskDirective,
    resumeFailedTask,
    adoptTaskToDraftNote,
    saveTaskAsFormalNote,
  } = useKnowvia();

  const task = state.tasks.find((t) => t.id === taskId);
  const [timelineOpen, setTimelineOpen] = useState(
    task ? task.status !== 'completed' : true
  );
  const [expandedStepIds, setExpandedStepIds] = useState<Record<string, boolean>>({});
  const [contextExpanded, setContextExpanded] = useState(false);
  const [directiveInput, setDirectiveInput] = useState('');
  const [selectedCitation, setSelectedCitation] = useState<EvidenceCitation | null>(null);
  const [rightRailOpen, setRightRailOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'evidence' | 'ai'>('evidence');
  const [rightWidth, setRightWidth] = useState(350);
  const [provFilter, setProvFilter] = useState<ProvenanceType | 'all'>('all');
  const [newPlanStepTitle, setNewPlanStepTitle] = useState('');

  useEffect(() => {
    if (task) {
      // Reading-first: auto-open left rail when planning/running/failed; let report shine when completed
      setTimelineOpen(task.status !== 'completed');
      setSelectedCitation(null);
      setRightRailOpen(false);
      setProvFilter('all');
    }
  }, [task?.id, task?.status]);

  useEffect(() => {
    if (contextRailSignal && contextRailSignal.view === 'task_detail') {
      setRightRailOpen(true);
      if (contextRailSignal.tab === 'ai') setRightTab('ai');
    }
  }, [contextRailSignal]);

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

  const openCitationEvidence = (cit: EvidenceCitation) => {
    setSelectedCitation(cit);
    setRightTab('evidence');
    setRightRailOpen(true);
  };

  if (!task) {
    return (
      <div className="p-12 text-center text-sm text-[var(--text-muted)]">
        未找到该研究任务，请返回任务中心。
      </div>
    );
  }

  const usedMemories = state.memories.filter((m) => task.usedMemoryIds.includes(m.id));
  const usedNotes = state.notes.filter((n) => task.usedNoteIds.includes(n.id));

  const handleSendDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveInput.trim()) return;
    addTaskDirective(task.id, directiveInput);
    setDirectiveInput('');
  };

  const handleJumpToCitationSource = (cit: EvidenceCitation) => {
    if (cit.sourceScope === 'personal_note' && cit.targetId) {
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

  const renderCitationChips = (citIds?: string[]) => {
    if (!citIds || citIds.length === 0) return null;
    return (
      <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
        {citIds.map((cid) => {
          const cit = task.citations.find((c) => c.id === cid);
          if (!cit) return null;
          const active = selectedCitation?.id === cit.id;
          return (
            <button
              key={cid}
              type="button"
              title={`${cit.title} · ${cit.locatorLabel}`}
              onClick={() => openCitationEvidence(cit)}
              className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded text-xs font-mono-code font-medium transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
              }`}
            >
              [{cit.index}]
            </button>
          );
        })}
      </span>
    );
  };

  const lockedSource = task.sourceId
    ? state.sources.find((s) => s.id === task.sourceId)
    : undefined;
  const lockedTopic = task.topicId
    ? state.topics.find((t) => t.id === task.topicId)
    : undefined;

  const scopeLabelMap: Record<AgentScope, string> = {
    source: lockedSource
      ? `仅当前资料《${lockedSource.title.slice(0, 20)}…》`
      : '仅当前资料',
    topic: lockedTopic ? `专题「${lockedTopic.name}」内资料与笔记` : '专题内资料与笔记',
    personal: '全部个人资料库',
    web: '公开网络',
    hybrid: '个人资料库 + 公开网络',
  };

  const completedStepsCount = task.steps.filter(
    (s) => s.status === 'completed' || s.status === 'reused'
  ).length;

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden">
      {/* Single Clean, Airy Task Header Bar */}
      <header className="px-5 sm:px-7 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setTimelineOpen((o) => !o)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                timelineOpen
                  ? 'bg-[var(--bg-active)] text-[var(--accent)] border-[var(--accent-border)]'
                  : 'bg-[var(--bg-app)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span>
                {task.status === 'planning'
                  ? '研究计划'
                  : `步骤与指令 (${completedStepsCount}/${task.steps.length})`}
              </span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight truncate">
                  {task.title}
                </h1>
                {task.status === 'running' && (
                  <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] animate-soft-pulse">
                    <Clock className="w-3 h-3" /> 运行中
                  </span>
                )}
                {task.status === 'planning' && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                    待确认计划
                  </span>
                )}
                {task.status === 'completed' && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                    草稿待审阅
                  </span>
                )}
                {task.status === 'failed' && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-text)]">
                    可断点恢复
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                范围：{scopeLabelMap[task.scope]} · {task.modelUsed}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {task.conversationId && (
              <button
                type="button"
                onClick={() => {
                  setActiveConversationId(task.conversationId!);
                  setRightTab('ai');
                  setRightRailOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                原对话
              </button>
            )}
            <button
              type="button"
              onClick={() => setRightRailOpen((o) => !o)}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              title={rightRailOpen ? '收起右栏' : '展开出处与 AI 右栏'}
            >
              {rightRailOpen ? (
                <PanelRightClose className="w-3.5 h-3.5" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" />
              )}
            </button>

            {task.status === 'running' && (
              <button
                type="button"
                onClick={() => advanceRunningTaskStep(task.id)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center gap-1.5 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                推进至下一步
              </button>
            )}

            {task.status === 'failed' && (
              <button
                type="button"
                onClick={() => resumeFailedTask(task.id)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                从断点恢复
              </button>
            )}

            {task.reportBlocks.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => adoptTaskToDraftNote(task.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1.5 cursor-pointer"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  采纳到草稿
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nid = saveTaskAsFormalNote(task.id);
                    if (nid) navigate({ view: 'notes', entityId: nid });
                  }}
                  className="btn-ink px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存为正式笔记
                </button>
              </>
            )}
          </div>
        </div>

        {/* Non-silent Model Switch Notice (only shown when triggered/present) */}
        {task.modelNotice && (
          <div className="rounded-lg bg-[var(--infer-bg)] border border-[var(--infer-border)] px-3.5 py-2 text-xs text-[var(--infer-text)] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{task.modelNotice}</span>
          </div>
        )}
      </header>

      {/* Reading-First Body: Collapsible Left Rail + Wide Report Centerpiece + Optional Citation Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* COLLAPSIBLE LEFT RAIL: Plan Confirmation OR Clean Step Timeline + Mid-Run Directives */}
        {timelineOpen && (
          <aside className="fixed inset-y-0 left-0 z-30 lg:static lg:z-auto w-[340px] sm:w-[370px] max-w-[90vw] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col shadow-[var(--shadow-lg)] lg:shadow-none">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
              <span className="text-sm font-semibold">
                {task.status === 'planning' ? '确认研究计划' : '步骤时间线与补充指令'}
              </span>
              <button
                type="button"
                onClick={() => setTimelineOpen(false)}
                className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                title="收起边栏，专注阅读报告"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {task.status === 'planning' ? (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    开始前可勾选增删研究步骤、确认来源范围与模型档位。扩大范围需手动切换。
                  </p>
                  {task.attachedAnchor && (
                    <div className="rounded-xl bg-[var(--accent-soft)]/60 border border-[var(--accent-border)] p-3 text-xs space-y-1">
                      <div className="font-semibold text-[var(--accent)] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>已连续锚定选段：{task.attachedAnchor.locatorLabel}</span>
                      </div>
                      <div className="text-[var(--text-secondary)] line-clamp-3">
                        “{task.attachedAnchor.quote}”
                      </div>
                    </div>
                  )}
                  <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                    {task.planSteps.map((ps, idx) => (
                      <label
                        key={ps.id}
                        className={`flex items-start gap-3 py-3 cursor-pointer ${
                          ps.included ? '' : 'opacity-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={ps.included}
                          onChange={() => {
                            const next = task.planSteps.map((x) =>
                              x.id === ps.id ? { ...x, included: !x.included } : x
                            );
                            updateTaskPlan(task.id, next);
                          }}
                          className="mt-1 w-4 h-4 accent-[var(--accent)]"
                        />
                        <div>
                          <div className="text-sm font-medium">
                            {idx + 1}. {ps.title}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                            {ps.description}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      value={newPlanStepTitle}
                      onChange={(e) => setNewPlanStepTitle(e.target.value)}
                      placeholder="补充一个步骤…"
                      className="flex-1 px-3 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newPlanStepTitle.trim()) return;
                        updateTaskPlan(task.id, [
                          ...task.planSteps,
                          {
                            id: genId('ps'),
                            title: newPlanStepTitle.trim(),
                            description: '用户自定义补充研究步骤',
                            included: true,
                          },
                        ]);
                        setNewPlanStepTitle('');
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-[var(--text-muted)] mb-1">检索范围</label>
                      <select
                        value={task.scope}
                        onChange={(e) =>
                          updateTaskPlan(task.id, task.planSteps, e.target.value as AgentScope)
                        }
                        className="w-full px-2.5 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                      >
                        {(task.sourceId || task.scope === 'source') && (
                          <option value="source">仅当前资料（锁定）</option>
                        )}
                        {(task.topicId || task.scope === 'topic') && (
                          <option value="topic">
                            {lockedTopic ? `专题·${lockedTopic.name}` : '当前专题'}
                          </option>
                        )}
                        <option value="personal">扩大至全部个人库</option>
                        <option value="web">仅公开网络</option>
                        <option value="hybrid">扩大至个人库 + 网络</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--text-muted)] mb-1">模型档位</label>
                      <select
                        value={task.modelTier}
                        onChange={(e) =>
                          updateTaskPlan(task.id, task.planSteps, undefined, e.target.value as ModelTier)
                        }
                        className="w-full px-2.5 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                      >
                        <option value="auto">自动（推荐）</option>
                        <option value="fast">快速模式</option>
                        <option value="deep">深入模式</option>
                      </select>
                    </div>
                  </div>

                  {task.planSteps.filter((p) => p.included).length === 0 && (
                    <div className="rounded-xl bg-[var(--danger-bg)]/65 border border-[var(--danger-border)] px-3.5 py-2.5 text-xs text-[var(--danger-text)] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>已取消全部研究步骤，请至少勾选保留 1 个步骤后再启动任务。</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={task.planSteps.filter((p) => p.included).length === 0}
                    onClick={() => startResearchTask(task.id)}
                    className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    确认计划并开始执行
                  </button>
                </div>
              ) : (
                /* Clean Minimal Vertical Timeline (no nested box-in-box!) */
                <div className="space-y-5">
                  <ol className="relative border-l border-[var(--border-subtle)] ml-2.5 space-y-5">
                    {task.steps.map((step) => {
                      const isExpanded = Boolean(expandedStepIds[step.id]);
                      const hasDetails =
                        Boolean(step.toolName) ||
                        Boolean(step.evidenceCards && step.evidenceCards.length > 0);
                      const appliedDirs = task.directives.filter((d) =>
                        step.appliedDirectiveIds?.includes(d.id)
                      );

                      return (
                        <li key={step.id} className="pl-5 relative">
                          <span className="absolute -left-[9px] top-0.5 w-[18px] h-[18px] rounded-full bg-[var(--bg-surface)] flex items-center justify-center">
                            {step.status === 'completed' && (
                              <CheckCircle2 className="w-4 h-4 text-[var(--fact-text)]" />
                            )}
                            {step.status === 'reused' && (
                              <RefreshCw className="w-3.5 h-3.5 text-[var(--synth-text)]" />
                            )}
                            {step.status === 'running' && (
                              <Clock className="w-4 h-4 text-[var(--accent)] animate-soft-pulse" />
                            )}
                            {step.status === 'pending' && (
                              <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--border-strong)]" />
                            )}
                            {step.status === 'failed' && (
                              <AlertTriangle className="w-4 h-4 text-[var(--danger-text)]" />
                            )}
                          </span>

                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-medium leading-snug">
                                {step.index}. {step.title}
                              </span>
                              {step.status === 'reused' && (
                                <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-[var(--synth-bg)] text-[var(--synth-text)]">
                                  已复用
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                              {step.description}
                            </p>

                            {appliedDirs.map((d) => (
                              <div
                                key={d.id}
                                className="rounded-lg bg-[var(--fact-bg)] px-2.5 py-1.5 text-xs text-[var(--fact-text)]"
                              >
                                ✓ 已应用补充指令：“{d.text}”
                              </div>
                            ))}

                            {hasDetails && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStepIds((prev) => ({
                                    ...prev,
                                    [step.id]: !prev[step.id],
                                  }))
                                }
                                className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                {isExpanded ? '收起过程证据' : '查看工具与中间证据'}
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            {isExpanded && (
                              <div className="pt-1.5 space-y-2">
                                {step.toolName && (
                                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-xs font-mono-code text-[var(--text-muted)]">
                                    <Wrench className="w-3 h-3" />
                                    {step.toolName}
                                    {step.durationSec ? ` · ${step.durationSec}s` : ''}
                                  </div>
                                )}
                                {step.evidenceCards?.map((ev, idx) => (
                                  <div
                                    key={idx}
                                    className="pl-3 border-l-2 border-[var(--border-strong)] text-xs space-y-0.5"
                                  >
                                    <div className="font-medium">
                                      {ev.title}{' '}
                                      <span className="text-[var(--text-muted)] font-normal">
                                        ({ev.sourceBadge})
                                      </span>
                                    </div>
                                    <div className="text-[var(--text-secondary)] leading-relaxed">
                                      {ev.snippet}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  {/* Mid-run Directives Queue */}
                  {task.directives.length > 0 && (
                    <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                      <div className="text-xs font-semibold text-[var(--text-muted)]">
                        运行中补充指令（{task.directives.length}）
                      </div>
                      {task.directives.map((d) => (
                        <div
                          key={d.id}
                          className={`p-3 rounded-xl text-xs space-y-1.5 ${
                            d.status === 'received'
                              ? 'bg-[var(--infer-bg)] text-[var(--infer-text)]'
                              : 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                          }`}
                        >
                          <div className="font-semibold">
                            {d.status === 'received'
                              ? '● 已收到（尚未应用 · 等待当前步骤完成）'
                              : `✓ 已应用于 步骤 ${d.appliedAtStepIndex}`}
                          </div>
                          <div className="text-[var(--text-primary)] leading-relaxed">“{d.text}”</div>
                          {d.appliedNote && (
                            <div className="text-[var(--text-secondary)]">{d.appliedNote}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mid-Run Directive Input */}
            {task.status === 'running' && (
              <form
                onSubmit={handleSendDirective}
                className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 space-y-2 shrink-0"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">运行中补充指令</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDirectiveInput('顺便补充一份风险与适用边界对照表，复用前面已完成的证据。')
                    }
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    填入示例
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={directiveInput}
                    onChange={(e) => setDirectiveInput(e.target.value)}
                    placeholder="随时追加想法，将在安全节点生效…"
                    className="flex-1 px-3 py-2 text-xs rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={!directiveInput.trim()}
                    className="px-3 py-2 rounded-lg text-xs font-medium bg-[var(--accent)] disabled:opacity-40 text-white cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}
          </aside>
        )}

        {/* MAIN CENTERPIECE: Spacious Book-Like Research Report Canvas */}
        <div className="flex-1 min-w-0 overflow-y-auto bg-[var(--bg-app)]">
          <div
            className={`${
              state.settings.readerWidth === 'wide' ? 'max-w-[1060px]' : 'max-w-[880px]'
            } mx-auto px-6 sm:px-10 py-8 space-y-6 transition-all duration-200`}
          >
            {/* Compact Grounding + Provenance Audit Line (replaces two bulky bars!) */}
            {task.reportBlocks.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setContextExpanded((e) => !e)}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Brain className="w-4 h-4 text-[var(--accent)]" />
                    <span>
                      本次参考：{task.citations.length} 处来源 · {usedNotes.length} 篇你的笔记 ·{' '}
                      {usedMemories.length} 条个人习惯
                    </span>
                    {contextExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Clean Provenance Audit Switcher */}
                  <div className="flex items-center gap-1 text-xs">
                    <Filter className="w-3.5 h-3.5 text-[var(--text-muted)] mr-1" />
                    {(
                      [
                        { id: 'all', label: '全部' },
                        { id: 'source_fact', label: '来源事实' },
                        { id: 'cross_synthesis', label: '跨源综合' },
                        { id: 'ai_inference', label: 'AI 推理' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setProvFilter(f.id)}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          provFilter === f.id
                            ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {contextExpanded && (
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 flex flex-wrap gap-2 text-xs">
                    {usedNotes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => navigate({ view: 'notes', entityId: n.id })}
                        className="px-2.5 py-1 rounded-lg bg-[var(--fact-bg)] text-[var(--fact-text)] hover:underline cursor-pointer"
                      >
                        📝 旧笔记：{n.title}
                      </button>
                    ))}
                    {usedMemories.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => navigate({ view: 'settings', settingsTab: 'memory' })}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        ✦ 习惯：{m.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {task.reportBlocks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-16 text-center space-y-3">
                <Sparkles className="w-8 h-8 mx-auto text-[var(--accent)] opacity-75" />
                <div className="text-base font-medium">
                  {task.status === 'planning'
                    ? '在左侧确认研究计划后，将在此生成可溯源报告草稿'
                    : task.status === 'failed'
                    ? '任务在收集证据前中断，点击右上角「从断点恢复」即可继续'
                    : '正在汇总证据并起草报告…'}
                </div>
                <p className="text-sm text-[var(--text-muted)]">
                  生成后可逐段核验「来源事实 / 跨源综合 / AI 推理」并点击编号直达原文页码。
                </p>
              </div>
            ) : (
              <article className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-7 py-8 sm:px-11 sm:py-10 shadow-[var(--shadow-sm)] space-y-6">
                <header className="pb-5 border-b border-[var(--border-subtle)] space-y-2">
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
                    {task.reportTitle}
                  </h2>
                </header>

                {task.reportBlocks.map((block) => {
                  if (block.kind === 'heading') {
                    return (
                      <h3 key={block.id} className="text-lg font-semibold pt-2 leading-snug">
                        {block.text}
                      </h3>
                    );
                  }

                  if (block.kind === 'paragraph') {
                    const dimmed =
                      provFilter !== 'all' && block.provenance && block.provenance !== provFilter;
                    return (
                      <div
                        key={block.id}
                        className={`space-y-2 transition-opacity ${dimmed ? 'opacity-20' : ''}`}
                      >
                        {block.provenance && <ProvenanceBadge type={block.provenance} />}
                        <p className="text-[15.5px] leading-[1.9] text-[var(--text-primary)]">
                          {block.text}
                          {renderCitationChips(block.citationIds)}
                        </p>
                      </div>
                    );
                  }

                  if (block.kind === 'callout') {
                    const dimmed =
                      provFilter !== 'all' && block.provenance && block.provenance !== provFilter;
                    return (
                      <div
                        key={block.id}
                        className={`rounded-xl p-5 border space-y-2.5 transition-opacity ${
                          block.provenance === 'ai_inference'
                            ? 'bg-[var(--infer-bg)]/55 border-[var(--infer-border)]'
                            : 'bg-[var(--synth-bg)]/55 border-[var(--synth-border)]'
                        } ${dimmed ? 'opacity-20' : ''}`}
                      >
                        {block.provenance && <ProvenanceBadge type={block.provenance} />}
                        <p className="text-[15px] leading-[1.85]">
                          {block.text}
                          {renderCitationChips(block.citationIds)}
                        </p>
                      </div>
                    );
                  }

                  if (block.kind === 'table' && block.table) {
                    return (
                      <div key={block.id} className="overflow-x-auto">
                        <table className="w-full text-sm border-collapse border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                          <thead>
                            <tr className="bg-[var(--bg-subtle)]">
                              {block.table.headers.map((h, i) => (
                                <th
                                  key={i}
                                  className="border border-[var(--border-subtle)] px-4 py-3 text-left font-semibold"
                                >
                                  {h}
                                </th>
                              ))}
                              <th className="border border-[var(--border-subtle)] px-4 py-3 text-left font-semibold w-[116px]">
                                溯源
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {block.table.rows.map((row, rIdx) => {
                              const dimmed =
                                provFilter !== 'all' && row.provenance !== provFilter;
                              return (
                                <tr
                                  key={rIdx}
                                  className={`transition-opacity ${dimmed ? 'opacity-20' : ''}`}
                                >
                                  {row.cells.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="border border-[var(--border-subtle)] px-4 py-3.5 leading-relaxed align-top"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                  <td className="border border-[var(--border-subtle)] px-4 py-3.5 align-top">
                                    <div className="flex flex-col gap-1.5 items-start">
                                      <ProvenanceBadge type={row.provenance} compact />
                                      <div>{renderCitationChips(row.citationIds)}</div>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  return null;
                })}

                {/* Clean Citations Reference List */}
                {task.citations.length > 0 && (
                  <footer className="pt-6 border-t border-[var(--border-subtle)] space-y-3">
                    <div className="text-sm font-semibold text-[var(--text-secondary)]">
                      参考来源与出处（点击核验原句）
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {task.citations.map((cit) => (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => openCitationEvidence(cit)}
                          className={`w-full text-left py-3 px-2 -mx-2 rounded-lg text-sm transition flex items-start justify-between gap-3 cursor-pointer ${
                            selectedCitation?.id === cit.id
                              ? 'bg-[var(--accent-soft)]/55'
                              : 'hover:bg-[var(--bg-subtle)]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-code text-xs font-semibold text-[var(--accent)]">
                                [{cit.index}]
                              </span>
                              <span
                                className={`text-xs px-2 py-0.5 rounded-md ${
                                  cit.sourceScope === 'personal_note'
                                    ? 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                                    : cit.sourceScope === 'public_web'
                                    ? 'bg-[var(--synth-bg)] text-[var(--synth-text)]'
                                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {cit.sourceScope === 'personal_note'
                                  ? '我的正式笔记'
                                  : cit.sourceScope === 'public_web'
                                  ? '公开网络'
                                  : '个人资料库'}
                              </span>
                              <span className="font-medium">{cit.title}</span>
                            </div>
                            <div className="text-xs text-[var(--text-muted)] mt-1 pl-6">
                              定位：{cit.locatorLabel}
                            </div>
                          </div>
                          <span className="text-xs text-[var(--accent)] shrink-0 mt-1">查看原句</span>
                        </button>
                      ))}
                    </div>
                  </footer>
                )}
              </article>
            )}
          </div>
        </div>

        {/* UNIFIED CONTEXTUAL RIGHT RAIL: 出处核验 | AI */}
        {rightRailOpen && (
          <aside
            style={{ width: `${rightWidth}px` }}
            className="fixed inset-y-0 right-0 z-30 xl:relative xl:inset-auto xl:z-auto max-w-[92vw] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col h-full overflow-hidden shadow-[var(--shadow-lg)] xl:shadow-none"
          >
            <div
              onMouseDown={startRightResize}
              title="拖拽调整右栏宽度"
              className="hidden xl:block absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize hover:bg-[var(--accent)]/30 transition z-10"
            />
            <div className="px-3.5 pt-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                {[
                  { id: 'evidence', label: `出处核验 (${task.citations.length})` },
                  { id: 'ai', label: 'AI 助手' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id as any)}
                    className={`px-2 py-2 text-xs font-medium border-b-2 transition cursor-pointer ${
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
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {rightTab === 'ai' ? (
              <div className="flex-1 min-h-0">
                <ContextAiPane
                  defaultContextType={
                    task.sourceId ? 'source' : task.topicId ? 'topic' : 'global'
                  }
                  defaultContextId={task.sourceId || task.topicId}
                  onSelectCitation={openCitationEvidence}
                />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {selectedCitation ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold flex items-center gap-2">
                        <span className="font-mono-code text-[var(--accent)]">
                          [{selectedCitation.index}]
                        </span>
                        原文证据核验
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedCitation(null)}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        全部列表
                      </button>
                    </div>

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
                        {selectedCitation.title}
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
                      onClick={() => handleJumpToCitationSource(selectedCitation)}
                      className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      {selectedCitation.sourceScope === 'personal_note'
                        ? '跳去查看原笔记'
                        : selectedCitation.sourceScope === 'public_web'
                        ? '打开公开网络原址'
                        : '跳去阅读器对应位置'}
                    </button>
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div className="text-xs text-[var(--text-muted)]">
                      点击报告中的 [1]–[{task.citations.length}] 编号或下方列表项核验原句：
                    </div>
                    {task.citations.map((cit) => (
                      <button
                        key={cit.id}
                        type="button"
                        onClick={() => setSelectedCitation(cit)}
                        className="w-full text-left p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] space-y-1 cursor-pointer"
                      >
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <span className="font-mono-code text-[var(--accent)]">[{cit.index}]</span>
                          <span className="truncate">{cit.title}</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{cit.locatorLabel}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
