import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Sparkles,
  Bot,
  FileText,
  BookOpen,
  GitCompare,
  ArrowRight,
  ChevronRight,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { RelationTypeBadge } from '../components/ui/Badges';
import { SourceCoverThumb, TopicIconBadge } from '../components/ui/VisualIcons';
import { ContextAiPane } from '../components/ContextAiPane';
import {
  getTopicBreadcrumb,
  getTopicMemberNotes,
  getTopicMemberSources,
} from '../utils/helpers';
import { AgentScope } from '../domain/types';

export const TopicView: React.FC<{ topicId: string }> = ({ topicId }) => {
  const {
    state,
    navigate,
    openImportModal,
    openContextAgent,
    createResearchTask,
    createNote,
    contextRailSignal,
  } = useKnowvia();

  const [includeSubtopics, setIncludeSubtopics] = useState(true);
  const [researchModalOpen, setResearchModalOpen] = useState(false);
  const [researchPrompt, setResearchPrompt] = useState('');
  const [researchTitle, setResearchTitle] = useState('');
  const [researchScope, setResearchScope] = useState<AgentScope>('topic');
  const [rightRailOpen, setRightRailOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'relations' | 'ai'>('relations');
  const [rightWidth, setRightWidth] = useState(360);

  useEffect(() => {
    if (contextRailSignal && contextRailSignal.view === 'topic') {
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

  const topic = state.topics.find((t) => t.id === topicId);
  const subtopics = state.topics.filter((t) => t.parentId === topicId);
  const breadcrumb = getTopicBreadcrumb(topicId, state.topics);

  const topicSources = useMemo(
    () => getTopicMemberSources(state.sources, state.topics, topicId, includeSubtopics),
    [state.sources, state.topics, topicId, includeSubtopics]
  );

  const topicNotes = useMemo(
    () => getTopicMemberNotes(state.notes, state.topics, topicId, includeSubtopics),
    [state.notes, state.topics, topicId, includeSubtopics]
  );

  const topicRelations = useMemo(
    () =>
      state.relations.filter(
        (r) => r.status !== 'dismissed' && topicSources.some((s) => s.id === r.fromSourceId)
      ),
    [state.relations, topicSources]
  );

  if (!topic) {
    return (
      <div className="p-10 text-center text-sm text-[var(--text-muted)]">
        未找到该专题，请从左侧专题树重新选择。
      </div>
    );
  }

  const openNewResearch = () => {
    setResearchTitle(`${topic.name}：核心方案分歧与证据综合`);
    setResearchPrompt(
      `结合「${topic.name}」专题下的 ${topicSources.length} 篇资料与我已沉淀的 ${topicNotes.length} 篇笔记，梳理核心分歧点与实操建议，生成一份带三类溯源标签和页码出处的综述草稿。`
    );
    setResearchScope('topic');
    setResearchModalOpen(true);
  };

  return (
    <div className="h-full flex min-h-0 overflow-hidden">
      <div className="flex-1 min-w-0 h-full overflow-y-auto">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8">
          {/* Header */}
          <header className="space-y-4 pb-6 border-b border-[var(--border-subtle)]">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                <TopicIconBadge icon={topic.icon} accent={topic.accent} size="lg" />
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
                    {breadcrumb.map((b, i) => (
                      <React.Fragment key={b.id}>
                        {i > 0 && <ChevronRight className="w-3.5 h-3.5" />}
                        <button
                          type="button"
                          onClick={() => navigate({ view: 'topic', entityId: b.id })}
                          className="hover:underline cursor-pointer"
                        >
                          {b.name}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold tracking-tight break-words">
                    {topic.name}
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)]">{topic.description}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openImportModal(topic.id)}
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  导入资料
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openContextAgent({ contextType: 'topic', contextId: topic.id });
                    setRightRailOpen(true);
                    setRightTab('ai');
                  }}
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  专题 AI
                </button>
                <button
                  type="button"
                  onClick={openNewResearch}
                  className="btn-ink px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  深度研究
                </button>
                <button
                  type="button"
                  onClick={() => setRightRailOpen((o) => !o)}
                  className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                  title={rightRailOpen ? '收起右栏' : '展开专题右栏'}
                >
                  {rightRailOpen ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

        {/* Subtopics */}
        {subtopics.length > 0 && (
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-muted)]">子专题</span>
              <label className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSubtopics}
                  onChange={(e) => setIncludeSubtopics(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                下方同时汇总子专题资料与笔记
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subtopics.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => navigate({ view: 'topic', entityId: st.id })}
                  className="p-3.5 rounded-2xl bg-[var(--bg-surface)] hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-sm)] border border-[var(--border-subtle)] text-left flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TopicIconBadge icon={st.icon} accent={st.accent} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{st.name}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                        {st.description}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Topic Sources */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[var(--text-secondary)]" />
              本专题资料（{topicSources.length}）
            </h2>
            {topicSources.length === 0 ? (
              <div className="py-10 text-center text-sm text-[var(--text-muted)] rounded-xl border border-dashed border-[var(--border-strong)]">
                本专题暂无资料，点击上方「导入资料」即可添加。
              </div>
            ) : (
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {topicSources.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => navigate({ view: 'reader', entityId: s.id })}
                    className="w-full text-left p-4 hover:bg-[var(--bg-subtle)]/45 transition cursor-pointer flex items-start gap-3.5"
                  >
                    <SourceCoverThumb source={s} variant="compact" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[15.5px] font-medium leading-snug">{s.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">{s.domain}</div>
                      {s.preview?.valueAssessment && (
                        <div className="text-xs text-[var(--accent)] pt-0.5">
                          {s.preview.valueAssessment.recommendationLabel}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Topic Knowledge Relations */}
          {topicRelations.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[var(--infer-text)]" />
                专题内知识关联与观点分歧（{topicRelations.length}）
              </h2>
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                {topicRelations.map((r) => {
                  const fromSrc = state.sources.find((s) => s.id === r.fromSourceId);
                  const targetTitle =
                    r.targetType === 'note'
                      ? state.notes.find((n) => n.id === r.targetId)?.title
                      : state.sources.find((s) => s.id === r.targetId)?.title;
                  return (
                    <div key={r.id} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <RelationTypeBadge type={r.relationType} />
                        <span className="text-sm font-medium">
                          {fromSrc?.title.slice(0, 22)}… ↔ {targetTitle?.slice(0, 24)}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {r.reason}
                      </p>
                      <div className="text-xs text-[var(--text-muted)]">证据：{r.evidence}</div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Topic Notes */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[var(--fact-text)]" />
              本专题笔记（{topicNotes.length}）
            </h2>
            <button
              type="button"
              onClick={() => {
                const id = createNote({
                  title: `${topic.name} 学习笔记`,
                  content: `# ${topic.name} 学习笔记\n\n## 核心要点\n- `,
                  status: 'draft',
                  topicIds: [topic.id],
                });
                navigate({ view: 'notes', entityId: id });
              }}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              + 新建笔记
            </button>
          </div>
          {topicNotes.length === 0 ? (
            <div className="py-8 text-center text-sm text-[var(--text-muted)] rounded-xl border border-dashed border-[var(--border-strong)]">
              暂无笔记，可通过阅读摘录或研究草稿沉淀。
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {topicNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigate({ view: 'notes', entityId: n.id })}
                  className="w-full text-left p-4 hover:bg-[var(--bg-subtle)]/40 transition cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{n.title}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-md shrink-0 ${
                        n.status === 'formal'
                          ? 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                          : 'bg-[var(--infer-bg)] text-[var(--infer-text)]'
                      }`}
                    >
                      {n.status === 'formal' ? `正式 v${n.currentVersion}` : '草稿'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">更新于 {n.updatedAt}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Launch Topic Research Modal */}
      {researchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setResearchModalOpen(false)}
        >
          <div
            className="w-full max-w-[560px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-semibold">发起专题多步研究任务</h3>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                复杂任务会先展示研究计划供你确认或修改，你也可以选择跳过计划编辑立即开始。
              </p>
            </div>
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  研究主题标题
                </label>
                <input
                  value={researchTitle}
                  onChange={(e) => setResearchTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  研究目标与要求
                </label>
                <textarea
                  rows={3}
                  value={researchPrompt}
                  onChange={(e) => setResearchPrompt(e.target.value)}
                  className="w-full px-3 py-2 text-sm leading-relaxed rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  检索来源范围
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'topic', label: '当前专题内' },
                    { id: 'personal', label: '全部个人库' },
                    { id: 'web', label: '仅公开网络' },
                    { id: 'hybrid', label: '专题 + 网络' },
                  ].map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setResearchScope(sc.id as AgentScope)}
                      className={`px-3 py-2 rounded-lg text-xs border cursor-pointer ${
                        researchScope === sc.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-medium'
                          : 'bg-[var(--bg-app)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResearchModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setResearchModalOpen(false);
                  createResearchTask({
                    title: researchTitle,
                    prompt: researchPrompt,
                    topicId: topic.id,
                    scope: researchScope,
                    modelTier: 'deep',
                    startImmediately: false,
                  });
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                查看并确认研究计划
              </button>
              <button
                type="button"
                onClick={() => {
                  setResearchModalOpen(false);
                  createResearchTask({
                    title: researchTitle,
                    prompt: researchPrompt,
                    topicId: topic.id,
                    scope: researchScope,
                    modelTier: 'deep',
                    startImmediately: true,
                  });
                }}
                className="px-3.5 py-2 rounded-lg text-sm font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
              >
                立即开始
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>

      {/* Unified Contextual Right Rail for TopicView (专题关联 | AI) */}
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
          <div className="px-3.5 pt-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {[
                { id: 'relations', label: `专题关联 (${topicRelations.length})` },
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
              <ContextAiPane defaultContextType="topic" defaultContextId={topic.id} />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {topicRelations.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] py-8 text-center">
                  本专题暂无关联记录
                </div>
              ) : (
                topicRelations.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] space-y-1.5"
                  >
                    <RelationTypeBadge type={r.relationType} />
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{r.reason}</p>
                    <div className="text-[11px] text-[var(--text-muted)]">{r.evidence}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
