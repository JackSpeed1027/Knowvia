import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Search,
  Sparkles,
  Send,
  Bot,
  Pin,
  Trash2,
  Brain,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  FilePlus2,
  BookOpen,
  FileText,
  Globe,
  Lock,
  Zap,
  X,
  ExternalLink,
  PanelLeft,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { AgentScope, ModelTier, EvidenceCitation } from '../domain/types';
import { RichMarkdown } from '../components/ui/RichMarkdown';

export const ChatView: React.FC = () => {
  const {
    state,
    activeConversationId,
    setActiveConversationId,
    conversationAnchors,
    setConversationAnchor,
    conversationDrafts,
    setConversationDraft,
    createConversation,
    togglePinConversation,
    deleteConversation,
    updateConversationConfig,
    sendAgentMessage,
    createResearchTask,
    saveChatReplyAsDraftNote,
    toggleMemory,
    navigate,
  } = useKnowvia();

  const [listOpen, setListOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'global' | 'topic' | 'source'>('all');
  const [memoryPopoverOpen, setMemoryPopoverOpen] = useState(false);
  const [expandedCtx, setExpandedCtx] = useState<Record<string, boolean>>({});
  const [selectedCitation, setSelectedCitation] = useState<EvidenceCitation | null>(null);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1024) setListOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeConv =
    state.conversations.find((c) => c.id === activeConversationId) || state.conversations[0];

  const convId = activeConv?.id || '__chat_new__';
  const input = conversationDrafts[convId] || '';
  const setInput = (val: string) => setConversationDraft(convId, val);
  // Item 03: Strictly per-conversation anchor! Switching to ESC will NEVER carry over Anthropic's anchor!
  const activeAnchor = activeConv ? conversationAnchors[activeConv.id] ?? null : null;

  const activeSource =
    activeConv?.contextType === 'source' && activeConv.contextId
      ? state.sources.find((s) => s.id === activeConv.contextId)
      : activeAnchor
      ? state.sources.find((s) => s.id === activeAnchor.sourceId)
      : undefined;

  // Item 04: Only explicit topicIds count as topic membership (NEVER recommendedTopicIds!)
  const activeTopic =
    activeConv?.contextType === 'topic' && activeConv.contextId
      ? state.topics.find((t) => t.id === activeConv.contextId)
      : activeSource?.topicIds[0]
      ? state.topics.find((t) => t.id === activeSource.topicIds[0])
      : undefined;

  const filteredConvs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.conversations.filter((c) => {
      if (catFilter !== 'all' && c.contextType !== catFilter) return false;
      if (q && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.conversations, catFilter, searchQuery]);

  const pinnedConvs = filteredConvs.filter((c) => c.pinned);
  const todayConvs = filteredConvs.filter(
    (c) => !c.pinned && (c.updatedAt.startsWith('2026-12-25') || c.updatedAt.startsWith('2026-12-26'))
  );
  const earlierConvs = filteredConvs.filter(
    (c) =>
      !c.pinned &&
      !c.updatedAt.startsWith('2026-12-25') &&
      !c.updatedAt.startsWith('2026-12-26')
  );

  const enabledMemories = state.memories.filter((m) => m.enabled);

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = input.trim();
    if (!clean) return;
    if (!activeConv) {
      createConversation({
        contextType: 'global',
        title: clean.slice(0, 22),
        initialMessage: { text: clean, anchor: null },
      });
      setInput('');
      return;
    }
    sendAgentMessage(activeConv.id, clean, activeAnchor);
  };

  const handleEscalateToTask = () => {
    if (!activeConv) return;
    const baseTitle = activeSource
      ? `${activeSource.title.slice(0, 24)} · 深度研究`
      : activeTopic
      ? `${activeTopic.name} · 深度研究`
      : activeConv.title;

    const promptText =
      input.trim() ||
      (activeAnchor
        ? `围绕「${activeAnchor.sourceTitle.slice(0, 24)}」选段（${activeAnchor.locatorLabel}）展开多步可溯源研究。`
        : `围绕「${baseTitle}」展开多步可溯源研究。`);

    // Strictly preserve active scope, sourceId, selectedSourceIds, and per-conversation anchor!
    createResearchTask({
      title: input.trim() ? input.trim().slice(0, 28) : baseTitle.slice(0, 28),
      prompt: promptText,
      topicId: activeConv.contextType === 'topic' ? activeConv.contextId : activeTopic?.id,
      sourceId: activeSource?.id,
      selectedSourceIds:
        activeConv.selectedSourceIds || (activeSource ? [activeSource.id] : undefined),
      anchor: activeAnchor,
      conversationId: activeConv.id,
      scope: activeConv.scope,
      modelTier: activeConv.modelTier === 'fast' ? 'deep' : activeConv.modelTier,
      startImmediately: false,
    });
  };

  const contextTagFor = (c: typeof state.conversations[number]) => {
    if (c.contextType === 'topic') {
      const tp = state.topics.find((t) => t.id === c.contextId);
      return {
        label: tp ? `专题 · ${tp.name}` : '专题对话',
        cls: 'bg-[var(--accent-soft)] text-[var(--accent)]',
      };
    }
    if (c.contextType === 'source') {
      return { label: '资料伴读', cls: 'bg-[var(--fact-bg)] text-[var(--fact-text)]' };
    }
    return { label: '自由对话', cls: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]' };
  };

  const renderConvGroup = (label: string, items: typeof state.conversations) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">{label}</div>
        {items.map((c) => {
          const active = activeConv?.id === c.id;
          const tag = contextTagFor(c);
          return (
            <div
              key={c.id}
              className={`group rounded-xl p-2.5 transition flex items-start justify-between gap-1.5 cursor-pointer ${
                active
                  ? 'bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
                  : 'hover:bg-[var(--bg-hover)] border border-transparent'
              }`}
              onClick={() => {
                setActiveConversationId(c.id);
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setListOpen(false);
                }
              }}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[13.5px] font-medium truncate">{c.title}</div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[11px] px-1.5 py-0.2 rounded ${tag.cls}`}>
                    {tag.label}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 shrink-0">
                <button
                  type="button"
                  title={c.pinned ? '取消置顶' : '置顶会话'}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinConversation(c.id);
                  }}
                  className="p-1 rounded hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] cursor-pointer"
                >
                  <Pin className={`w-3.5 h-3.5 ${c.pinned ? 'text-[var(--accent)]' : ''}`} />
                </button>
                <button
                  type="button"
                  title="删除会话"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConversation(c.id);
                  }}
                  className="p-1 rounded hover:bg-[var(--danger-bg)] text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const scopeOptions: Array<{ id: AgentScope; label: string }> = [
    ...(activeConv?.contextType === 'source' || Boolean(activeSource)
      ? [{ id: 'source' as AgentScope, label: '仅当前资料' }]
      : []),
    ...(activeConv?.contextType === 'topic' || Boolean(activeTopic)
      ? [{ id: 'topic' as AgentScope, label: activeTopic ? `专题·${activeTopic.name}` : '当前专题' }]
      : []),
    { id: 'personal', label: '个人知识库' },
    { id: 'web', label: '公开网络' },
    { id: 'hybrid', label: '个人库 + 网络' },
  ];

  const starterCards = [
    {
      title: '对比技术文章与我的旧笔记',
      prompt: '对比 Anthropic 关于 checkpoints 的文章与我已保存的《可溯源个人知识库设计要点》有哪些重叠、补充与分歧？',
    },
    {
      title: '跨文献梳理高龄心衰分歧',
      prompt: '结合我库里的慢性心衰指南、本土队列和旧笔记，用对比表格梳理高龄低血压患者的核心用药分歧。',
    },
    {
      title: '围绕方法学查漏补缺',
      prompt: '检查我现有文献中的亚组结论，有哪些需要警惕观察性队列偏倚或交互 P 值误读？',
    },
  ];

  const handleJumpCitation = (cit: EvidenceCitation) => {
    if (cit.sourceScope === 'personal_note' && cit.targetId) {
      navigate({ view: 'notes', entityId: cit.targetId });
    } else if (cit.targetId) {
      const pageMatch = cit.locatorLabel.match(/第\s*(\d+)\s*页/);
      const tsMatch = cit.locatorLabel.match(/(\d{2}):(\d{2})/);
      navigate({
        view: 'reader',
        entityId: cit.targetId,
        readerPage: pageMatch ? Number(pageMatch[1]) : undefined,
        readerTimestamp: tsMatch ? Number(tsMatch[1]) * 60 + Number(tsMatch[2]) : undefined,
      });
    }
  };

  return (
    <div className="h-full flex min-h-0 overflow-hidden bg-[var(--bg-app)] relative">
      {/* Left Conversations Rail (overlay drawer on < lg, docked on lg+) */}
      {listOpen && (
        <>
          <div
            className="fixed inset-0 z-20 bg-black/30 lg:hidden"
            onClick={() => setListOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-30 lg:static lg:z-auto w-[272px] max-w-[85vw] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:bg-[var(--bg-sidebar)]/65 flex flex-col h-full shadow-[var(--shadow-lg)] lg:shadow-none">
            <div className="p-3.5 space-y-2.5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    createConversation({ contextType: 'global', title: '新对话' });
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) setListOpen(false);
                  }}
                  className="btn-ink flex-1 py-2 px-3 rounded-xl text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  新建对话
                </button>
                <button
                  type="button"
                  onClick={() => setListOpen(false)}
                  className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索历史对话…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-center gap-1 text-xs">
                {[
                  { id: 'all', label: '全部' },
                  { id: 'global', label: '自由' },
                  { id: 'topic', label: '专题' },
                  { id: 'source', label: '伴读' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCatFilter(t.id as any)}
                    className={`flex-1 py-1 rounded-lg transition cursor-pointer ${
                      catFilter === t.id
                        ? 'bg-[var(--bg-surface)] text-[var(--accent)] font-medium shadow-xs'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
              {renderConvGroup('置顶', pinnedConvs)}
              {renderConvGroup('今天', todayConvs)}
              {renderConvGroup('近期', earlierConvs)}
              {filteredConvs.length === 0 && (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  暂无匹配的对话记录
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      {/* Center Wide Chat Stage */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Chat Top Control Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setListOpen((o) => !o)}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer shrink-0"
              title={listOpen ? '收起会话列表' : '展开会话列表'}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-[15px] font-semibold truncate">
                {activeConv?.title || '新对话'}
              </h2>
              {activeSource && activeConv?.scope === 'source' && (
                <div className="text-[11px] text-[var(--accent)] truncate">
                  当前范围锁定：《{activeSource.title}》
                </div>
              )}
            </div>
          </div>

          {activeConv && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-subtle)] p-1 rounded-xl">
                {scopeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConversationConfig(activeConv.id, { scope: opt.id })}
                    className={`px-2 py-1 rounded-lg text-[11px] sm:text-xs transition cursor-pointer ${
                      activeConv.scope === opt.id
                        ? 'bg-[var(--bg-surface)] text-[var(--accent)] font-medium shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={activeConv.modelTier}
                onChange={(e) =>
                  updateConversationConfig(activeConv.id, {
                    modelTier: e.target.value as ModelTier,
                  })
                }
                className="px-2 py-1.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                <option value="auto">自动模型</option>
                <option value="fast">快速</option>
                <option value="deep">深入</option>
              </select>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMemoryPopoverOpen((o) => !o)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>记忆 ({enabledMemories.length})</span>
                </button>
                {memoryPopoverOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setMemoryPopoverOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-[310px] sm:w-[340px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-4 z-30 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">当前生效的个人记忆</span>
                        <button
                          type="button"
                          onClick={() => {
                            setMemoryPopoverOpen(false);
                            navigate({ view: 'settings', settingsTab: 'memory' });
                          }}
                          className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          全部管理 →
                        </button>
                      </div>
                      <div className="space-y-2 max-h-[260px] overflow-y-auto">
                        {state.memories.map((m) => (
                          <label
                            key={m.id}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-[var(--bg-subtle)] cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={m.enabled}
                              onChange={() => toggleMemory(m.id)}
                              className="mt-0.5 accent-[var(--accent)]"
                            />
                            <div>
                              <div className="font-medium">{m.title}</div>
                              <div className="text-[var(--text-muted)] mt-0.5">{m.sourceLabel}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
          <div className="max-w-[840px] mx-auto space-y-6">
            {(!activeConv || activeConv.messages.length === 0) && (
              <div className="py-8 sm:py-12 space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold tracking-tight">
                    {activeSource
                      ? `围绕《${activeSource.title.slice(0, 30)}》深入探讨`
                      : '基于你的个人知识库，开始探讨'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    已连接 {state.sources.filter((s) => !s.deletedAt).length} 份资料、
                    {state.notes.filter((n) => n.status === 'formal').length} 篇正式笔记与{' '}
                    {enabledMemories.length} 条个人习惯
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {starterCards.map((sc, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setInput(sc.prompt)}
                      className="text-left p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-sm)] transition space-y-1.5 cursor-pointer"
                    >
                      <div className="text-sm font-semibold">{sc.title}</div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {sc.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeConv?.messages.map((msg) => {
              const isUser = msg.role === 'user';
              const ctxOpen = Boolean(expandedCtx[msg.id]);
              const linkedTask = msg.linkedTaskId
                ? state.tasks.find((t) => t.id === msg.linkedTaskId)
                : null;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-2`}
                >
                  {msg.attachedAnchor && (
                    <div className="max-w-[90%] sm:max-w-[78%] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 text-xs space-y-1">
                      <div className="font-medium text-[var(--accent)] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {msg.attachedAnchor.sourceTitle} · {msg.attachedAnchor.locatorLabel}
                        </span>
                      </div>
                      <div className="text-[var(--text-secondary)] line-clamp-2">
                        “{msg.attachedAnchor.quote}”
                      </div>
                    </div>
                  )}

                  {!isUser && msg.contextUsed && (
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden max-w-full">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCtx((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                        }
                        className="px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] flex items-center gap-2 cursor-pointer"
                      >
                        <Brain className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span className="truncate">
                          参考了 {msg.contextUsed.sourceNames.length} 份资料 ·{' '}
                          {msg.contextUsed.noteNames.length} 篇旧笔记 ·{' '}
                          {msg.contextUsed.memoryLabels.length} 条记忆
                        </span>
                        {ctxOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                      {ctxOpen && (
                        <div className="px-3.5 pb-3 pt-1.5 border-t border-[var(--border-subtle)] text-xs space-y-1.5 text-[var(--text-secondary)]">
                          <div>范围：{msg.contextUsed.scopeLabel}</div>
                          {msg.contextUsed.sourceNames.length > 0 && (
                            <div>资料：{msg.contextUsed.sourceNames.join('、')}</div>
                          )}
                          {msg.contextUsed.noteNames.length > 0 && (
                            <div>旧笔记：{msg.contextUsed.noteNames.join('、')}</div>
                          )}
                          <div>
                            记忆：
                            {msg.contextUsed.memoryLabels.length > 0
                              ? msg.contextUsed.memoryLabels.join('；')
                              : '无启用记忆'}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 text-[14.5px] sm:text-[15.5px] leading-[1.85] ${
                      isUser
                        ? 'bg-[var(--bg-user-bubble)] text-[var(--text-primary)] max-w-[90%] sm:max-w-[78%]'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] w-full'
                    }`}
                  >
                    {isUser ? (
                      msg.content
                    ) : (
                      <RichMarkdown
                        content={msg.content}
                        citations={msg.citations}
                        onSelectCitation={setSelectedCitation}
                      />
                    )}

                    {!isUser && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
                        {msg.citations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedCitation(c)}
                            className="px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] text-[var(--text-secondary)] flex items-center gap-1.5 transition cursor-pointer max-w-full"
                          >
                            {c.sourceScope === 'personal_note' ? (
                              <FileText className="w-3.5 h-3.5 text-[var(--fact-text)] shrink-0" />
                            ) : c.sourceScope === 'public_web' ? (
                              <Globe className="w-3.5 h-3.5 text-[var(--synth-text)] shrink-0" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            )}
                            <span className="truncate">
                              [{c.index}] {c.title.slice(0, 20)} · {c.locatorLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {linkedTask && (
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'task_detail', entityId: linkedTask.id })}
                        className="mt-4 w-full text-left p-3.5 rounded-xl bg-[var(--accent-soft)]/70 border border-[var(--accent-border)] hover:opacity-95 transition flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
                            <Bot className="w-4 h-4" />
                            进入对应研究工作台
                          </div>
                          <div className="text-sm font-semibold truncate mt-0.5">
                            {linkedTask.title}
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      </button>
                    )}

                    {!isUser && (
                      <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>
                          {msg.createdAt} {msg.modelLabel ? `· ${msg.modelLabel}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => saveChatReplyAsDraftNote(activeConv.id, msg.id)}
                          className="text-[var(--text-secondary)] hover:text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          存为笔记草稿
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Spacious Composer (Preserves per-conversation anchor & draft!) */}
        <div className="px-4 sm:px-8 lg:px-10 py-3.5 sm:py-4 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] shrink-0">
          <div className="max-w-[840px] mx-auto space-y-2.5">
            {activeAnchor && (
              <div className="rounded-xl bg-[var(--accent-soft)]/75 border border-[var(--accent-border)] px-3.5 py-2.5 flex items-start justify-between gap-2.5">
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-semibold text-[var(--accent)] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      已连续携带选段：{activeAnchor.sourceTitle} ·{' '}
                      {activeAnchor.locatorLabel}
                    </span>
                  </div>
                  <div className="text-[var(--text-secondary)] line-clamp-2">
                    “{activeAnchor.quote}”
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => activeConv && setConversationAnchor(activeConv.id, null)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  title="移除携带选段"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {state.quickPrompts.slice(0, 4).map((qp) => (
                <button
                  key={qp.id}
                  type="button"
                  onClick={() => setInput(qp.promptTemplate)}
                  className="px-2.5 py-1 rounded-full text-xs bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3 h-3 text-[var(--accent)]" />
                  {qp.name}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSend}
              className="rounded-2xl bg-[var(--bg-app)] border border-[var(--border-subtle)] focus-within:border-[var(--border-strong)] p-3 space-y-2 transition"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="输入问题，或保留当前范围升级为多步深度研究…"
                className="w-full bg-transparent text-sm sm:text-[15px] leading-relaxed focus:outline-none resize-none px-1"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleEscalateToTask}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-[var(--accent)]" />
                  升级为多步深度研究
                </button>
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="btn-ink px-4 py-1.5 rounded-xl text-xs sm:text-sm font-medium disabled:opacity-35 flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  发送
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Optional Citation Evidence Drawer */}
      {selectedCitation && (
        <aside className="fixed inset-y-0 right-0 z-30 xl:static xl:z-auto w-[330px] max-w-[90vw] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 overflow-y-auto space-y-4 shadow-[var(--shadow-lg)] xl:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">原文核验 [{selectedCitation.index}]</span>
            <button
              type="button"
              onClick={() => setSelectedCitation(null)}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div>
            <div className="text-sm font-semibold">{selectedCitation.title}</div>
            <div className="text-xs font-mono-code text-[var(--accent)] mt-1">
              {selectedCitation.locatorLabel}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hl-yellow)]/45 p-4 text-sm leading-relaxed">
            “{selectedCitation.quote}”
          </div>
          <button
            type="button"
            onClick={() => handleJumpCitation(selectedCitation)}
            className="w-full py-2 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            前往原文查看
          </button>
        </aside>
      )}
    </div>
  );
};
