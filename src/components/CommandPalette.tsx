import React, { useState, useMemo } from 'react';
import { Search, FileText, BookOpen, Bot, Globe, ArrowRight, Sparkles } from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    activeSources,
    state,
    navigate,
    openImportModal,
    openContextAgent,
  } = useKnowvia();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedSources = activeSources
      .filter((s) => !q || s.title.toLowerCase().includes(q) || s.domain.toLowerCase().includes(q))
      .slice(0, 4);
    const matchedNotes = state.notes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
      .slice(0, 3);
    const matchedTasks = state.tasks
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .slice(0, 2);
    return { matchedSources, matchedNotes, matchedTasks };
  }, [query, activeSources, state.notes, state.tasks]);

  if (!commandPaletteOpen) return null;

  const closeAnd = (fn: () => void) => {
    setCommandPaletteOpen(false);
    setQuery('');
    fn();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px] flex items-start justify-center pt-[12vh] p-4"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-[580px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索个人资料、正式笔记、研究任务，或输入关键词进入全局检索…"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2 space-y-3">
          {query.trim() && (
            <button
              type="button"
              onClick={() => closeAnd(() => navigate({ view: 'search', entityId: query.trim() }))}
              className="w-full px-3 py-2 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium flex items-center justify-between hover:opacity-90 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5" />
                在全局搜索中查看「{query.trim()}」（同时区分我的个人库与公开网络）
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <div>
            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              我的个人库 · 资料
            </div>
            {results.matchedSources.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => closeAnd(() => navigate({ view: 'reader', entityId: s.id }))}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="text-xs truncate">{s.title}</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">{s.domain}</span>
              </button>
            ))}
          </div>

          <div>
            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              我的个人库 · 笔记
            </div>
            {results.matchedNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => closeAnd(() => navigate({ view: 'notes', entityId: n.id }))}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="text-xs truncate">{n.title}</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                  {n.status === 'formal' ? `正式 v${n.currentVersion}` : '草稿'}
                </span>
              </button>
            ))}
          </div>

          <div>
            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              研究任务与快捷动作
            </div>
            {results.matchedTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => closeAnd(() => navigate({ view: 'task_detail', entityId: t.id }))}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Bot className="w-3.5 h-3.5 text-[var(--fact-text)] shrink-0" />
                  <span className="text-xs truncate">{t.title}</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">{t.status}</span>
              </button>
            ))}
            <div className="flex items-center gap-2 px-2 pt-1">
              <button
                type="button"
                onClick={() => closeAnd(() => openImportModal(null))}
                className="px-2.5 py-1 rounded-md text-[11px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] cursor-pointer"
              >
                + 导入新资料
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => openContextAgent({ contextType: 'global' }))}
                className="px-2.5 py-1 rounded-md text-[11px] bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                唤出全局 Agent
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
