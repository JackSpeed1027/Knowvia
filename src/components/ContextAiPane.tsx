import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Bot,
  ChevronDown,
  ChevronUp,
  Brain,
  Lock,
  ArrowUpRight,
  Zap,
  Globe,
  BookOpen,
  FileText,
  Maximize2,
  X,
  Plus,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { AgentScope, EvidenceCitation, ModelTier } from '../domain/types';
import { RichMarkdown } from './ui/RichMarkdown';

interface ContextAiPaneProps {
  defaultContextType?: 'source' | 'topic' | 'global';
  defaultContextId?: string;
  onSelectCitation?: (cit: EvidenceCitation) => void;
  showCloseButton?: boolean;
  onClose?: () => void;
}

export const ContextAiPane: React.FC<ContextAiPaneProps> = ({
  defaultContextType,
  defaultContextId,
  onSelectCitation,
  showCloseButton = false,
  onClose,
}) => {
  const {
    state,
    activeConversationId,
    setActiveConversationId,
    conversationAnchors,
    setConversationAnchor,
    conversationDrafts,
    setConversationDraft,
    createConversation,
    updateConversationConfig,
    sendAgentMessage,
    createResearchTask,
    setAgentDrawerOpen,
    navigate,
  } = useKnowvia();

  const [expandedContextMsgIds, setExpandedContextMsgIds] = useState<Record<string, boolean>>({});

  // Ensure an appropriate conversation exists for the active context when embedded
  useEffect(() => {
    if (!defaultContextType || defaultContextType === 'global') return;
    const current = state.conversations.find((c) => c.id === activeConversationId);
    if (
      current &&
      current.contextType === defaultContextType &&
      current.contextId === defaultContextId
    ) {
      return;
    }
    const match = state.conversations.find(
      (c) => c.contextType === defaultContextType && c.contextId === defaultContextId
    );
    if (match) {
      setActiveConversationId(match.id);
    } else if (defaultContextId) {
      createConversation({
        contextType: defaultContextType,
        contextId: defaultContextId,
      });
    }
  }, [
    defaultContextType,
    defaultContextId,
    activeConversationId,
    state.conversations,
    setActiveConversationId,
    createConversation,
  ]);

  const activeConv =
    state.conversations.find((c) => c.id === activeConversationId) || state.conversations[0];

  const convId = activeConv?.id || '__default__';
  const input = conversationDrafts[convId] || '';
  const setInput = (val: string) => setConversationDraft(convId, val);
  const activeAnchor = activeConv ? conversationAnchors[activeConv.id] ?? null : null;

  const activeSource =
    activeConv?.contextType === 'source' && activeConv.contextId
      ? state.sources.find((s) => s.id === activeConv.contextId)
      : activeAnchor
      ? state.sources.find((s) => s.id === activeAnchor.sourceId)
      : undefined;

  // Item 04: Only treat explicit topicIds membership as activeTopic (NEVER recommendedTopicIds!)
  const activeTopic =
    activeConv?.contextType === 'topic' && activeConv.contextId
      ? state.topics.find((t) => t.id === activeConv.contextId)
      : activeSource?.topicIds[0]
      ? state.topics.find((t) => t.id === activeSource.topicIds[0])
      : undefined;

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConv || !input.trim()) return;
    sendAgentMessage(activeConv.id, input, activeAnchor);
  };

  const handleEscalateToTask = () => {
    if (!activeConv) return;
    const baseTitle = activeSource
      ? `${activeSource.title.slice(0, 22)} · 深入分析`
      : activeTopic
      ? `${activeTopic.name} · 深度研究`
      : activeConv.title;

    const promptText =
      input.trim() ||
      (activeAnchor
        ? `围绕「${activeAnchor.sourceTitle.slice(0, 24)}」中的选段（${activeAnchor.locatorLabel}）展开可溯源深度研究。`
        : `围绕「${baseTitle}」展开多步可溯源深度研究。`);

    // Preserve EXACT current scope & source/anchor — NEVER silently expand or fallback to topic-hf!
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

  const handleJumpCitation = (c: EvidenceCitation) => {
    if (onSelectCitation) {
      onSelectCitation(c);
      return;
    }
    if (c.sourceScope === 'personal_note' && c.targetId) {
      navigate({ view: 'notes', entityId: c.targetId });
    } else if (c.sourceScope === 'personal_source' && c.targetId) {
      const pageMatch = c.locatorLabel.match(/第\s*(\d+)\s*页/);
      const tsMatch = c.locatorLabel.match(/(\d{2}):(\d{2})/);
      navigate({
        view: 'reader',
        entityId: c.targetId,
        readerPage: pageMatch ? Number(pageMatch[1]) : undefined,
        readerTimestamp: tsMatch ? Number(tsMatch[1]) * 60 + Number(tsMatch[2]) : undefined,
      });
    }
  };

  const scopeOptions: Array<{ id: AgentScope; label: string }> = [
    ...(activeConv?.contextType === 'source' || Boolean(activeSource)
      ? [{ id: 'source' as AgentScope, label: '仅当前资料' }]
      : []),
    ...(activeConv?.contextType === 'topic' || Boolean(activeTopic)
      ? [{ id: 'topic' as AgentScope, label: activeTopic ? `专题·${activeTopic.name.slice(0, 6)}` : '当前专题' }]
      : []),
    { id: 'personal', label: '全部个人库' },
    { id: 'web', label: '公开网络' },
    { id: 'hybrid', label: '个人库+网络' },
  ];

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden bg-[var(--bg-surface)]">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <select
            value={activeConv?.id || ''}
            onChange={(e) => setActiveConversationId(e.target.value)}
            aria-label="切换会话"
            className="text-xs font-semibold bg-transparent focus:outline-none truncate max-w-full flex-1 cursor-pointer"
          >
            {state.conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title="新建当前上下文会话"
            onClick={() =>
              createConversation({
                contextType: defaultContextType || activeConv?.contextType || 'global',
                contextId: defaultContextId || activeConv?.contextId,
              })
            }
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="全屏打开（保留当前会话、选段与未发问题）"
            onClick={() => {
              if (activeConv) setActiveConversationId(activeConv.id);
              setAgentDrawerOpen(false);
              navigate({ view: 'chat' });
            }}
            className="px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>全屏</span>
          </button>
          {showCloseButton && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Explicit Scope & Context Continuity Strip */}
      {activeConv && (
        <div className="px-3.5 py-2.5 bg-[var(--bg-subtle)]/75 border-b border-[var(--border-subtle)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[var(--text-muted)] truncate">
              范围：
              <strong className="text-[var(--text-primary)] font-medium">
                {activeConv.scope === 'source' && activeSource
                  ? `仅当前资料《${activeSource.title.slice(0, 14)}…》`
                  : scopeOptions.find((s) => s.id === activeConv.scope)?.label || activeConv.scope}
              </strong>
            </span>
            <select
              value={activeConv.modelTier}
              onChange={(e) =>
                updateConversationConfig(activeConv.id, {
                  modelTier: e.target.value as ModelTier,
                })
              }
              className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] cursor-pointer shrink-0"
            >
              <option value="auto">自动模型</option>
              <option value="fast">快速</option>
              <option value="deep">深入</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1">
            {scopeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateConversationConfig(activeConv.id, { scope: opt.id })}
                className={`px-2 py-0.5 rounded text-[11px] transition border cursor-pointer ${
                  activeConv.scope === opt.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-medium'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeConv && activeConv.messages.length === 0 && (
          <div className="py-6 text-center space-y-2">
            <Sparkles className="w-5 h-5 mx-auto text-[var(--accent)] opacity-80" />
            <div className="text-xs font-medium">
              {activeSource
                ? `已锚定当前资料《${activeSource.title.slice(0, 22)}…》`
                : '已准备好围绕当前上下文为你检索与研究'}
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] px-3 leading-relaxed">
              默认严格限定在当前所选范围，扩大范围需你主动切换；切至全屏或升级深度研究时会话、选段与草稿自动连续。
            </p>
          </div>
        )}

        {activeConv?.messages.map((msg) => {
          const isUser = msg.role === 'user';
          const ctxExpanded = Boolean(expandedContextMsgIds[msg.id]);
          const linkedTask = msg.linkedTaskId
            ? state.tasks.find((t) => t.id === msg.linkedTaskId)
            : null;

          return (
            <div key={msg.id} className={`space-y-1.5 ${isUser ? 'pl-5' : ''}`}>
              {msg.attachedAnchor && (
                <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-2 text-[11px] space-y-0.5">
                  <div className="font-medium text-[var(--accent)] flex items-center gap-1">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      携带选段：{msg.attachedAnchor.locatorLabel}
                    </span>
                  </div>
                  <div className="text-[var(--text-secondary)] line-clamp-2">
                    “{msg.attachedAnchor.quote}”
                  </div>
                </div>
              )}

              {!isUser && msg.contextUsed && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedContextMsgIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                    }
                    className="w-full px-2.5 py-1.5 text-[11px] flex items-center justify-between text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Brain className="w-3 h-3 text-[var(--accent)] shrink-0" />
                      <span className="truncate">
                        本次参考：{msg.contextUsed.sourceNames.length} 资料 ·{' '}
                        {msg.contextUsed.noteNames.length} 笔记 ·{' '}
                        {msg.contextUsed.memoryLabels.length} 记忆
                      </span>
                    </span>
                    {ctxExpanded ? (
                      <ChevronUp className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    )}
                  </button>
                  {ctxExpanded && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t border-[var(--border-subtle)] space-y-1.5 text-[11px]">
                      <div>
                        <span className="text-[var(--text-muted)]">检索范围：</span>
                        <span>{msg.contextUsed.scopeLabel}</span>
                      </div>
                      {msg.contextUsed.sourceNames.length > 0 && (
                        <div>
                          <span className="text-[var(--text-muted)]">引用资料：</span>
                          <span>{msg.contextUsed.sourceNames.join('、')}</span>
                        </div>
                      )}
                      {msg.contextUsed.noteNames.length > 0 && (
                        <div>
                          <span className="text-[var(--text-muted)]">引用旧笔记：</span>
                          <span className="text-[var(--fact-text)]">
                            {msg.contextUsed.noteNames.join('、')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-[1.75] ${
                  isUser
                    ? 'bg-[var(--bg-user-bubble)] text-[var(--text-primary)] ml-auto'
                    : 'bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                {isUser ? (
                  msg.content
                ) : (
                  <RichMarkdown
                    content={msg.content}
                    compact
                    citations={msg.citations}
                    onSelectCitation={handleJumpCitation}
                  />
                )}
              </div>

              {!isUser && msg.citations && msg.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {msg.citations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleJumpCitation(c)}
                      className="px-2 py-0.5 rounded-md text-[10.5px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer max-w-full"
                    >
                      {c.sourceScope === 'personal_note' ? (
                        <FileText className="w-2.5 h-2.5 text-[var(--fact-text)] shrink-0" />
                      ) : c.sourceScope === 'public_web' ? (
                        <Globe className="w-2.5 h-2.5 text-[var(--synth-text)] shrink-0" />
                      ) : (
                        <BookOpen className="w-2.5 h-2.5 text-[var(--accent)] shrink-0" />
                      )}
                      <span className="truncate">
                        [{c.index}] {c.title.slice(0, 16)} · {c.locatorLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {linkedTask && (
                <button
                  type="button"
                  onClick={() => navigate({ view: 'task_detail', entityId: linkedTask.id })}
                  className="w-full text-left p-2.5 rounded-xl bg-[var(--accent-soft)]/70 border border-[var(--accent-border)] hover:opacity-95 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--accent)] flex items-center gap-1">
                      <Bot className="w-3.5 h-3.5" />
                      查看对应研究任务工作台
                    </div>
                    <div className="text-xs font-medium truncate mt-0.5">{linkedTask.title}</div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--accent)] shrink-0" />
                </button>
              )}

              <div className="text-[10px] text-[var(--text-muted)] flex items-center justify-between px-1">
                <span>{msg.createdAt}</span>
                {msg.modelLabel && <span>{msg.modelLabel}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Input Area */}
      <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2 shrink-0">
        {activeAnchor && (
          <div className="rounded-lg bg-[var(--accent-soft)]/70 border border-[var(--accent-border)] p-2 flex items-start justify-between gap-2">
            <div className="min-w-0 text-[11px]">
              <div className="font-semibold text-[var(--accent)] flex items-center gap-1">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">已携带选段：{activeAnchor.locatorLabel}</span>
              </div>
              <div className="text-[var(--text-secondary)] truncate">
                “{activeAnchor.quote}”
              </div>
            </div>
            <button
              type="button"
              onClick={() => activeConv && setConversationAnchor(activeConv.id, null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1">
          {state.quickPrompts.slice(0, 3).map((qp) => (
            <button
              key={qp.id}
              type="button"
              onClick={() => setInput(qp.promptTemplate)}
              className="shrink-0 px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
            >
              <Zap className="w-2.5 h-2.5 text-[var(--accent)]" />
              {qp.name}
            </button>
          ))}
        </div>

        <form onSubmit={handleSend} className="space-y-2">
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
            placeholder="提问、追问当前选段，或保留当前范围升级为深度研究…"
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)] resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleEscalateToTask}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-[var(--accent)]" />
              升级深度研究
            </button>
            <button
              type="submit"
              disabled={!input.trim()}
              className="btn-ink px-3.5 py-1.5 rounded-xl text-xs font-medium disabled:opacity-35 flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              发送
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
