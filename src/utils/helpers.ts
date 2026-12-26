import {
  TopicFolder,
  ReportBlock,
  EvidenceCitation,
  ProvenanceType,
  SourceItem,
  NoteDocument,
} from '../domain/types';

export function formatNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function normalizeUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

export function getTopicBreadcrumb(topicId: string, topics: TopicFolder[]): TopicFolder[] {
  const path: TopicFolder[] = [];
  let cur = topics.find((t) => t.id === topicId);
  let guard = 0;
  while (cur && guard < 10) {
    path.unshift(cur);
    cur = cur.parentId ? topics.find((t) => t.id === cur!.parentId) : undefined;
    guard++;
  }
  return path;
}

export function getDescendantTopicIds(topicId: string, topics: TopicFolder[]): string[] {
  const ids = [topicId];
  const children = topics.filter((t) => t.parentId === topicId);
  for (const child of children) {
    ids.push(...getDescendantTopicIds(child.id, topics));
  }
  return ids;
}

export function getTopicPathLabel(topicId: string, topics: TopicFolder[]): string {
  return getTopicBreadcrumb(topicId, topics)
    .map((t) => t.name)
    .join(' / ');
}

/**
 * Canonical topic membership rule shared by TopicView, TopicsDirectoryView, HomeView, and scopedRetrieval.
 * AI-recommended topics (`recommendedTopicIds`) are NEVER treated as membership until explicitly assigned to `topicIds`.
 */
export function getTopicMemberSources(
  sources: SourceItem[],
  topics: TopicFolder[],
  topicId: string,
  includeSubtopics = true
): SourceItem[] {
  const scopeIds = includeSubtopics ? getDescendantTopicIds(topicId, topics) : [topicId];
  return sources.filter((s) => !s.deletedAt && s.topicIds.some((id) => scopeIds.includes(id)));
}

export function getTopicMemberNotes(
  notes: NoteDocument[],
  topics: TopicFolder[],
  topicId: string,
  includeSubtopics = true
): NoteDocument[] {
  const scopeIds = includeSubtopics ? getDescendantTopicIds(topicId, topics) : [topicId];
  return notes.filter((n) => n.topicIds.some((id) => scopeIds.includes(id)));
}

export function provenanceMeta(type: ProvenanceType): {
  label: string;
  short: string;
  description: string;
  className: string;
} {
  switch (type) {
    case 'source_fact':
      return {
        label: '来源事实',
        short: '事实',
        description: '直接出自原始资料或个人笔记的明文证据',
        className: 'bg-[var(--fact-bg)] text-[var(--fact-text)] border border-[var(--fact-border)]',
      };
    case 'cross_synthesis':
      return {
        label: '跨源综合',
        short: '综合',
        description: '交叉比对多份资料或结合你的旧笔记归纳出的结论',
        className: 'bg-[var(--synth-bg)] text-[var(--synth-text)] border border-[var(--synth-border)]',
      };
    case 'ai_inference':
      return {
        label: 'AI 推理',
        short: '推理',
        description: '基于背景知识与逻辑补全的推断，建议自行核验',
        className: 'bg-[var(--infer-bg)] text-[var(--infer-text)] border border-[var(--infer-border)]',
      };
  }
}

export function reportBlocksToMarkdown(
  title: string,
  blocks: ReportBlock[],
  citations: EvidenceCitation[]
): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const block of blocks) {
    if (block.kind === 'heading') {
      lines.push(`${block.level === 3 ? '###' : '##'} ${block.text || ''}`, '');
    } else if (block.kind === 'paragraph' || block.kind === 'callout') {
      const prov = block.provenance ? `[${provenanceMeta(block.provenance).label}] ` : '';
      const cits = (block.citationIds || [])
        .map((cid) => citations.find((c) => c.id === cid))
        .filter(Boolean)
        .map((c) => `[${c!.index}]`)
        .join('');
      const prefix = block.kind === 'callout' ? '> ' : '';
      lines.push(`${prefix}${prov}${block.text || ''} ${cits}`.trim(), '');
    } else if (block.kind === 'table' && block.table) {
      lines.push(`| ${block.table.headers.join(' | ')} | 溯源 |`);
      lines.push(`| ${block.table.headers.map(() => ':---').join(' | ')} | :--- |`);
      for (const row of block.table.rows) {
        const cits = row.citationIds
          .map((cid) => citations.find((c) => c.id === cid))
          .filter(Boolean)
          .map((c) => `[${c!.index}]`)
          .join('');
        lines.push(`| ${row.cells.join(' | ')} | ${provenanceMeta(row.provenance).short} ${cits} |`);
      }
      lines.push('');
    }
  }
  if (citations.length > 0) {
    lines.push('## 参考来源与出处', '');
    for (const c of citations) {
      const scope =
        c.sourceScope === 'personal_note'
          ? '个人笔记'
          : c.sourceScope === 'personal_source'
          ? '个人资料库'
          : '公开网络';
      lines.push(`- [${c.index}]（${scope}）**${c.title}** · ${c.locatorLabel}`);
    }
  }
  return lines.join('\n');
}

export function maskApiKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 6)}••••••••••••${trimmed.slice(-4)}`;
}

export function genId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}
