import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  LayoutGrid,
  ListTree,
  BookOpen,
  FileText,
  ChevronRight,
  FolderPlus,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { TopicIconBadge, TOPIC_ICON_OPTIONS } from '../components/ui/VisualIcons';
import {
  getDescendantTopicIds,
  getTopicMemberNotes,
  getTopicMemberSources,
  getTopicPathLabel,
} from '../utils/helpers';

export const TopicsDirectoryView: React.FC = () => {
  const { state, navigate, createTopic } = useKnowvia();
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grouped' | 'tree'>('grouped');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newParent, setNewParent] = useState<string>('');
  const [newIcon, setNewIcon] = useState('folder');

  const rootTopics = useMemo(
    () => state.topics.filter((t) => t.parentId === null),
    [state.topics]
  );

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return state.topics.filter(
      (t) =>
        t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
    );
  }, [state.topics, query]);

  const getCounts = (topicId: string) => {
    const srcCount = getTopicMemberSources(state.sources, state.topics, topicId, true).length;
    const noteCount = getTopicMemberNotes(state.notes, state.topics, topicId, true).length;
    return { srcCount, noteCount };
  };

  const openCreateSubtopic = (parentId: string | null) => {
    setNewParent(parentId || '');
    setNewName('');
    setNewDesc('');
    setNewIcon('folder');
    setCreateOpen(true);
  };

  const renderTreeRows = (parentId: string | null, depth = 0): React.ReactNode => {
    const list = state.topics.filter((t) => t.parentId === parentId);
    return list.map((t) => {
      const { srcCount, noteCount } = getCounts(t.id);
      return (
        <React.Fragment key={t.id}>
          <div
            style={{ paddingLeft: `${20 + depth * 28}px` }}
            className="pr-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--bg-subtle)]/50 transition group"
          >
            <button
              type="button"
              onClick={() => navigate({ view: 'topic', entityId: t.id })}
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
            >
              <TopicIconBadge icon={t.icon} accent={t.accent} size="sm" />
              <div className="min-w-0">
                <div className="text-[15px] font-medium truncate">{t.name}</div>
                <div className="text-xs text-[var(--text-muted)] truncate">{t.description}</div>
              </div>
            </button>
            <div className="flex items-center gap-4 shrink-0 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                {srcCount}
              </span>
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                {noteCount}
              </span>
              <button
                type="button"
                title="在此专题下新建子专题"
                onClick={() => openCreateSubtopic(t.id)}
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate({ view: 'topic', entityId: t.id })}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          {renderTreeRows(t.id, depth + 1)}
        </React.Fragment>
      );
    });
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 sm:px-10 py-8 space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">全部专题</h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            {state.topics.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-[260px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索专题…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="flex items-center gap-0.5 p-1 bg-[var(--bg-subtle)] rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'grouped'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
              title="按领域分组视图"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
              title="完整层级目录"
            >
              <ListTree className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openCreateSubtopic(null)}
            className="btn-ink px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            新建专题
          </button>
        </div>
      </header>

      {/* Search results flat mode when filtering */}
      {searchMatches ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {searchMatches.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              没有找到匹配的专题
            </div>
          ) : (
            searchMatches.map((t) => {
              const { srcCount, noteCount } = getCounts(t.id);
              const path = t.parentId ? getTopicPathLabel(t.parentId, state.topics) : '一级专题';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate({ view: 'topic', entityId: t.id })}
                  className="w-full text-left px-5 py-4 hover:bg-[var(--bg-subtle)]/50 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TopicIconBadge icon={t.icon} accent={t.accent} size="md" />
                    <div className="min-w-0">
                      <div className="text-xs text-[var(--text-muted)]">{path}</div>
                      <div className="text-[15px] font-semibold truncate">{t.name}</div>
                    </div>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] shrink-0">
                    {srcCount} 资料 · {noteCount} 笔记
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : viewMode === 'grouped' ? (
        /* Clear Hierarchical Domain Cards (zero confusing parent/child duplication!) */
        <div className="space-y-5">
          {rootTopics.map((root) => {
            const descIds = getDescendantTopicIds(root.id, state.topics);
            const subtopics = state.topics.filter(
              (t) => t.id !== root.id && descIds.includes(t.id)
            );
            const { srcCount, noteCount } = getCounts(root.id);

            return (
              <section
                key={root.id}
                className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-5 shadow-[var(--shadow-sm)]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'topic', entityId: root.id })}
                    className="flex items-start gap-4 text-left group cursor-pointer"
                  >
                    <TopicIconBadge icon={root.icon} accent={root.accent} size="lg" />
                    <div>
                      <div className="text-lg font-semibold group-hover:text-[var(--accent)] transition flex items-center gap-2">
                        {root.name}
                        <ChevronRight className="w-4 h-4 text-[var(--text-muted)] opacity-60 group-hover:translate-x-0.5 transition" />
                      </div>
                      <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                        {root.description}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-4 text-xs text-[var(--text-muted)] shrink-0">
                    <span>{srcCount} 资料</span>
                    <span>{noteCount} 笔记</span>
                    <button
                      type="button"
                      onClick={() => openCreateSubtopic(root.id)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      子专题
                    </button>
                  </div>
                </div>

                {subtopics.length > 0 && (
                  <div className="pt-4 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {subtopics.map((sub) => {
                      const sc = getCounts(sub.id);
                      const parentName =
                        sub.parentId && sub.parentId !== root.id
                          ? state.topics.find((x) => x.id === sub.parentId)?.name
                          : null;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => navigate({ view: 'topic', entityId: sub.id })}
                          className="text-left p-3.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/70 transition flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <TopicIconBadge icon={sub.icon} accent={sub.accent} size="sm" />
                            <div className="min-w-0">
                              {parentName && (
                                <div className="text-[11px] text-[var(--text-muted)] truncate">
                                  {parentName} /
                                </div>
                              )}
                              <div className="text-sm font-medium truncate">{sub.name}</div>
                              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                                {sc.srcCount} 资料 · {sc.noteCount} 笔记
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {renderTreeRows(null)}
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-[460px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-[var(--shadow-lg)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">
              {newParent
                ? `新建子专题（隶属于 ${state.topics.find((t) => t.id === newParent)?.name}）`
                : '新建专题'}
            </h3>
            <div className="space-y-3">
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="专题名称"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]"
              />
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="专题简介（可选）"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]"
              />
              <select
                value={newParent}
                onChange={(e) => setNewParent(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)]"
              >
                <option value="">作为一级专题</option>
                {state.topics.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    隶属于：{getTopicPathLabel(tp.id, state.topics)}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2 pt-1">
                {TOPIC_ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewIcon(opt.id)}
                    className={`p-1.5 rounded-xl border cursor-pointer ${
                      newIcon === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <TopicIconBadge icon={opt.id} accent="#3854B0" size="sm" />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newName.trim()) return;
                  const id = createTopic(newName, newParent || null, newDesc, newIcon);
                  setCreateOpen(false);
                  navigate({ view: 'topic', entityId: id });
                }}
                className="btn-ink px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
              >
                创建并进入
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
