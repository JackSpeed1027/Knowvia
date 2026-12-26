import React, { useState } from 'react';
import {
  Bot,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileEdit,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { AgentScope } from '../domain/types';

export const TasksView: React.FC = () => {
  const { state, navigate, createResearchTask } = useKnowvia();
  const [filter, setFilter] = useState<'all' | 'running' | 'planning' | 'completed' | 'failed'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('HFpEF 双基石治疗（SGLT2i + 非奈利酮）最新证据综述');
  const [prompt, setPrompt] = useState(
    '结合我个人库中的 FINEARTS-HF 亚组分析、2026 ESC 更新以及我已保存的正式笔记，评估 HFpEF 患者联用 SGLT2i 与非奈利酮的获益与高钾血症风险，输出可溯源综述草稿。'
  );
  const [scope, setScope] = useState<AgentScope>('hybrid');

  const filtered = state.tasks.filter((t) => (filter === 'all' ? true : t.status === filter));

  return (
    <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">研究任务</h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            {state.tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="btn-ink px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新建研究任务
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {[
          { id: 'all', label: `全部 (${state.tasks.length})` },
          { id: 'running', label: `进行中 (${state.tasks.filter((t) => t.status === 'running').length})` },
          { id: 'planning', label: `待确认 (${state.tasks.filter((t) => t.status === 'planning').length})` },
          { id: 'completed', label: `已完成 (${state.tasks.filter((t) => t.status === 'completed').length})` },
          { id: 'failed', label: `中断可恢复 (${state.tasks.filter((t) => t.status === 'failed').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              filter === tab.id
                ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Spacious List */}
      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
        {filtered.map((t) => {
          const completedSteps = t.steps.filter(
            (s) => s.status === 'completed' || s.status === 'reused'
          ).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => navigate({ view: 'task_detail', entityId: t.id })}
              className="w-full text-left p-5 hover:bg-[var(--bg-subtle)]/40 transition space-y-2.5 cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {t.status === 'running' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium bg-[var(--accent-soft)] text-[var(--accent)] animate-soft-pulse">
                      <Clock className="w-3.5 h-3.5" /> 后台运行中
                    </span>
                  )}
                  {t.status === 'planning' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                      <FileEdit className="w-3.5 h-3.5" /> 待确认计划
                    </span>
                  )}
                  {t.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium bg-[var(--fact-bg)] text-[var(--fact-text)]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 报告草稿已就绪
                    </span>
                  )}
                  {t.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium bg-[var(--danger-bg)] text-[var(--danger-text)]">
                      <AlertTriangle className="w-3.5 h-3.5" /> 已中断 · 可断点恢复
                    </span>
                  )}
                  {t.savedAsNoteId && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--fact-text)]">
                      已存正式笔记
                    </span>
                  )}
                </div>
                <span className="text-[var(--text-muted)]">{t.updatedAt}</span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-base font-semibold leading-snug">{t.title}</div>
                  <p className="text-sm text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {t.prompt}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1.5" />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)] pt-1">
                <span>
                  步骤进度：{completedSteps} / {t.steps.length}
                </span>
                <span>{t.modelUsed}</span>
                {t.conversationId && (
                  <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                    <MessageSquare className="w-3.5 h-3.5" />
                    关联原对话
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Create Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[560px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Bot className="w-4 h-4 text-[var(--accent)]" />
              创建新的多步研究任务
            </h3>
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  研究标题
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  研究要求
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="w-full px-3 py-2 text-sm leading-relaxed rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'topic', label: '当前专题' },
                  { id: 'personal', label: '全部个人库' },
                  { id: 'web', label: '公开网络' },
                  { id: 'hybrid', label: '个人库 + 网络' },
                ].map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScope(sc.id as AgentScope)}
                    className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                      scope === sc.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-medium'
                        : 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  createResearchTask({
                    title,
                    prompt,
                    topicId: 'topic-hf',
                    scope,
                    modelTier: 'deep',
                    startImmediately: false,
                  });
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent)] text-white cursor-pointer"
              >
                先查看并修改研究计划
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  createResearchTask({
                    title,
                    prompt,
                    topicId: 'topic-hf',
                    scope,
                    modelTier: 'deep',
                    startImmediately: true,
                  });
                }}
                className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] cursor-pointer"
              >
                立即开始
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
