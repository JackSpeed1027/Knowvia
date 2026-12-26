import React, { useState, useMemo } from 'react';
import {
  Search,
  BookOpen,
  FileText,
  Bot,
  Globe,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';

export const SearchView: React.FC<{ initialQuery?: string }> = ({ initialQuery }) => {
  const { state, activeSources, navigate, openContextAgent } = useKnowvia();
  const [query, setQuery] = useState(initialQuery || '高龄 心衰');
  const [typeFilter, setTypeFilter] = useState<'all' | 'source' | 'note' | 'task'>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  const tokens = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query]
  );

  const matches = (text: string) => {
    if (tokens.length === 0) return true;
    const lower = text.toLowerCase();
    return tokens.some((tk) => lower.includes(tk));
  };

  const personalResults = useMemo(() => {
    const out: Array<{
      id: string;
      kind: 'source' | 'note' | 'task';
      title: string;
      snippet: string;
      meta: string;
      onClick: () => void;
    }> = [];

    if (typeFilter === 'all' || typeFilter === 'source') {
      for (const s of activeSources) {
        if (topicFilter !== 'all' && !s.topicIds.includes(topicFilter)) continue;
        const body = `${s.title} ${s.preview?.overview.summary || ''} ${s.tags.join(' ')}`;
        if (matches(body)) {
          out.push({
            id: s.id,
            kind: 'source',
            title: s.title,
            snippet:
              s.preview?.overview.summary ||
              s.parseError ||
              `来源：${s.domain}`,
            meta: `${s.domain} · ${s.organizeStatus === 'organized' ? '已整理' : '收件箱'}`,
            onClick: () => navigate({ view: 'reader', entityId: s.id }),
          });
        }
      }
    }

    if (typeFilter === 'all' || typeFilter === 'note') {
      for (const n of state.notes) {
        if (topicFilter !== 'all' && !n.topicIds.includes(topicFilter)) continue;
        if (matches(`${n.title} ${n.content}`)) {
          out.push({
            id: n.id,
            kind: 'note',
            title: n.title,
            snippet: n.content.replace(/[#>*|`]/g, ' ').slice(0, 140) + '…',
            meta: n.status === 'formal' ? `正式笔记 · v${n.currentVersion}` : '草稿笔记',
            onClick: () => navigate({ view: 'notes', entityId: n.id }),
          });
        }
      }
    }

    if (typeFilter === 'all' || typeFilter === 'task') {
      for (const t of state.tasks) {
        if (topicFilter !== 'all' && t.topicId !== topicFilter) continue;
        if (matches(`${t.title} ${t.prompt} ${t.reportTitle}`)) {
          out.push({
            id: t.id,
            kind: 'task',
            title: t.title,
            snippet: t.prompt,
            meta: `Agent 研究产物 · ${t.status}`,
            onClick: () => navigate({ view: 'task_detail', entityId: t.id }),
          });
        }
      }
    }

    return out;
  }, [activeSources, state.notes, state.tasks, typeFilter, topicFilter, tokens, navigate]);

  const publicWebResults = useMemo(() => {
    if (!query.trim()) return [];
    return [
      {
        title: `ESC 2026 Heart Failure Clinical Consensus & Elderly Subgroup Q&A`,
        domain: 'escardio.org',
        snippet: `公开学术动态补充：欧洲基层全科随访间隔与 STRONG-HF 密集监测条件的差异讨论（关键词：${query.trim()}）。`,
        url: 'https://www.escardio.org/congress-2026-hf-qa',
      },
      {
        title: `PubMed 最新检索索引：${query.trim()} 相关 2026 临床研究综述`,
        domain: 'pubmed.ncbi.nlm.nih.gov',
        snippet: '原型演示公开网络检索区：与左侧「我的个人库结果」严格隔离呈现，避免混淆自有沉淀与外部网页。',
        url: 'https://pubmed.ncbi.nlm.nih.gov/',
      },
    ];
  }, [query]);

  return (
    <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">搜索</h1>
      </div>

      {/* Search bar + Filters */}
      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入关键词检索个人资料、正式笔记、研究产物或公开网络…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <button
            type="button"
            onClick={() => openContextAgent({ contextType: 'global' })}
            className="px-3.5 py-2 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs font-medium flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            交给 Agent 综合回答
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1">
            {[
              { id: 'all', label: '全部类型' },
              { id: 'source', label: '资料' },
              { id: 'note', label: '笔记' },
              { id: 'task', label: 'AI 研究产物' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id as any)}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  typeFilter === t.id
                    ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="px-2.5 py-1 rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs"
          >
            <option value="all">全部专题</option>
            {state.topics.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Separated Results Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Personal Library Results */}
        <section className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[var(--accent)]" />
              我的个人库结果（{personalResults.length}）
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">
              来源：你的私人资料、正式/草稿笔记与已保存研究任务
            </span>
          </div>

          {personalResults.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-muted)]">
              个人库中未匹配到与「{query}」直接相关的内容。
            </div>
          ) : (
            <div className="space-y-2.5">
              {personalResults.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={item.onClick}
                  className="w-full text-left rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] p-4 transition space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[11px]">
                    {item.kind === 'note' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[var(--fact-bg)] text-[var(--fact-text)] font-medium">
                        <FileText className="w-3 h-3" /> 个人笔记
                      </span>
                    )}
                    {item.kind === 'source' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-medium">
                        <BookOpen className="w-3 h-3" /> 个人资料
                      </span>
                    )}
                    {item.kind === 'task' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
                        <Bot className="w-3 h-3" /> 研究任务产物
                      </span>
                    )}
                    <span className="text-[var(--text-muted)]">{item.meta}</span>
                  </div>
                  <div className="text-[15px] font-semibold">{item.title}</div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {item.snippet}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Public Web Results (strictly separated) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-[var(--synth-text)]" />
              公开网络结果（外部参考）
            </h2>
          </div>

          <div className="space-y-2.5">
            {publicWebResults.map((w, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] px-1.5 py-0.2 rounded bg-[var(--synth-bg)] text-[var(--synth-text)]">
                    公开互联网 · {w.domain}
                  </span>
                  <a
                    href={w.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--text-muted)] hover:text-[var(--accent)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="text-xs font-semibold leading-snug">{w.title}</div>
                <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                  {w.snippet}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
