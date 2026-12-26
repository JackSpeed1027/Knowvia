import React, { useState, useMemo } from 'react';
import {
  Search,
  RotateCcw,
  Trash2,
  Plus,
  ExternalLink,
  Tag,
  LayoutGrid,
  List,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { ParseStatusBadge, AiStatusBadge } from '../components/ui/Badges';
import { SourceCoverThumb, TopicIconBadge } from '../components/ui/VisualIcons';
import { SourceType } from '../domain/types';

export const SourcesView: React.FC = () => {
  const {
    state,
    activeSources,
    navigate,
    openImportModal,
    moveBackToInbox,
    softDeleteSource,
  } = useKnowvia();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<SourceType | 'all'>('all');
  const [orgFilter, setOrgFilter] = useState<'all' | 'organized' | 'inbox'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [layout, setLayout] = useState<'list' | 'cards'>('list');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    activeSources.forEach((s) => s.tags.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [activeSources]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeSources.filter((s) => {
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;
      if (orgFilter !== 'all' && s.organizeStatus !== orgFilter) return false;
      if (tagFilter !== 'all' && !s.tags.includes(tagFilter)) return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.domain.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeSources, query, typeFilter, orgFilter, tagFilter]);

  return (
    <div className="max-w-[1200px] mx-auto px-6 sm:px-10 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">资料库</h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            {activeSources.length}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-0.5 p-1 bg-[var(--bg-subtle)] rounded-xl">
            <button
              type="button"
              onClick={() => setLayout('list')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                layout === 'list'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
              title="列表视图"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('cards')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                layout === 'cards'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
              title="封面卡片视图"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openImportModal(null)}
            className="btn-ink px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            导入资料
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选标题、来源站点…"
            className="w-full pl-10 pr-3 py-2 text-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--border-strong)]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as SourceType | 'all')}
          className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          <option value="all">全部类型</option>
          <option value="pdf">PDF 论文</option>
          <option value="web">网页文章</option>
          <option value="video">视频课程</option>
          <option value="doc">文档</option>
        </select>
        <select
          value={orgFilter}
          onChange={(e) => setOrgFilter(e.target.value as any)}
          className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          <option value="all">全部状态</option>
          <option value="organized">已整理</option>
          <option value="inbox">收件箱</option>
        </select>
        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          <option value="all">全部标签</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-14 text-center text-sm text-[var(--text-muted)]">
          没有符合当前条件的资料
        </div>
      ) : layout === 'cards' ? (
        /* Visual Cover Card Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="group rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)] transition p-4 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => navigate({ view: 'reader', entityId: s.id })}
                  className="block w-full text-left cursor-pointer space-y-3"
                >
                  <SourceCoverThumb source={s} variant="card" />
                  <div className="text-[15px] font-semibold leading-snug group-hover:text-[var(--accent)] transition">
                    {s.title}
                  </div>
                </button>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <span>{s.domain}</span>
                  {s.organizeStatus === 'inbox' && (
                    <span className="px-2 py-0.2 rounded-md font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                      待整理
                    </span>
                  )}
                  {s.parseStatus !== 'parsed' && <ParseStatusBadge status={s.parseStatus} />}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 min-w-0">
                  {s.topicIds.slice(0, 2).map((tid) => {
                    const tp = state.topics.find((t) => t.id === tid);
                    if (!tp) return null;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => navigate({ view: 'topic', entityId: tid })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)] cursor-pointer"
                      >
                        <TopicIconBadge icon={tp.icon} accent={tp.accent} size="xs" />
                        <span>{tp.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {s.organizeStatus === 'organized' && (
                    <button
                      type="button"
                      onClick={() => moveBackToInbox(s.id)}
                      title="放回收件箱重新整理"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => softDeleteSource(s.id)}
                    title="移至回收站"
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Clean Cover-Thumb List with Subtle Hover Actions (no repetitive button noise!) */
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="group p-4 sm:px-5 hover:bg-[var(--bg-subtle)]/45 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => navigate({ view: 'reader', entityId: s.id })}
                  className="cursor-pointer shrink-0"
                >
                  <SourceCoverThumb source={s} variant="compact" />
                </button>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'reader', entityId: s.id })}
                    className="text-left text-[15.5px] font-medium hover:text-[var(--accent)] transition block cursor-pointer leading-snug"
                  >
                    {s.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">{s.domain}</span>
                    {s.organizeStatus === 'inbox' && (
                      <span className="px-2 py-0.2 rounded-md font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
                        待整理
                      </span>
                    )}
                    {s.parseStatus !== 'parsed' && <ParseStatusBadge status={s.parseStatus} />}
                    {s.aiStatus !== 'ready' && <AiStatusBadge status={s.aiStatus} />}
                    {s.topicIds.map((tid) => {
                      const tp = state.topics.find((t) => t.id === tid);
                      if (!tp) return null;
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => navigate({ view: 'topic', entityId: tid })}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <TopicIconBadge icon={tp.icon} accent={tp.accent} size="xs" />
                          {tp.name}
                        </button>
                      );
                    })}
                    {s.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[var(--text-muted)] bg-[var(--bg-app)]"
                      >
                        <Tag className="w-3 h-3" />
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Clean hover-revealed subtle actions (always visible on touch/mobile) */}
              <div className="flex items-center gap-1 shrink-0 sm:opacity-35 sm:group-hover:opacity-100 transition">
                {s.organizeStatus === 'organized' && (
                  <button
                    type="button"
                    onClick={() => moveBackToInbox(s.id)}
                    title="放回收件箱重新整理"
                    className="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] flex items-center gap-1 text-xs cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">放回收件箱</span>
                  </button>
                )}
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  title="访问原站"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => softDeleteSource(s.id)}
                  title="移至回收站"
                  className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
