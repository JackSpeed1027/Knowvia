import {
  AgentConversation,
  AgentMessage,
  AgentScope,
  AnchorLocator,
  EvidenceCitation,
  KnowviaState,
  ModelTier,
  NoteDocument,
  ReportBlock,
  ResearchTask,
  SourceItem,
} from '../domain/types';
import {
  formatSeconds,
  genId,
  getTopicMemberNotes,
  getTopicMemberSources,
} from '../utils/helpers';

export interface ScopedContextResult {
  scopeLabel: string;
  matchedSources: SourceItem[];
  matchedNotes: NoteDocument[];
  citations: EvidenceCitation[];
  webUsed: boolean;
  isStrictlySingleSource: boolean;
  insufficientEvidence: boolean;
}

const DOMAIN_HINTS = [
  'checkpoint',
  'checkpoints',
  'steering',
  'anthropic',
  'agent',
  'rag',
  'tool',
  'scope',
  'compaction',
  'memory',
  'obsidian',
  'github',
  '知识库',
  '可溯源',
  '防幻觉',
  '工作流',
  '设计要点',
  '设计',
  '锚点',
  '漂移',
  '快照',
  '主权',
  '记忆',
  '草稿',
  '心衰',
  '慢性心衰',
  '高龄',
  '低血压',
  '四联',
  'sglt2',
  'sglt2i',
  'arni',
  'mra',
  'esc',
  'aha',
  'hfpef',
  'hfref',
  'finearts',
  '非奈利酮',
  'china-hf',
  '队列',
  '亚组',
  '交互',
  '指南',
  '综述',
  '方法学',
  '随访',
  '停药率',
];

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'how',
  'what',
  'why',
  'are',
  'from',
  'that',
  'this',
  'into',
  'about',
  '怎么',
  '什么',
  '哪些',
  '请问',
  '如何',
  '一个',
  '可以',
  '进行',
  '关于',
  '帮我',
  '一下',
  '的是',
  '以及',
  '我们',
  '这个',
  '那个',
  '为什么',
  '有什么',
  '有没有',
  '能否',
  '多少',
  '哪里',
  '怎样',
  '介绍',
  '说明',
  '分析',
  '总结',
  '整理',
  '回答',
  '问题',
  '内容',
  '主要',
  '相关',
  '有关',
  '之间',
  '里面',
  '当中',
  '现在',
  '目前',
  '哪些',
  '核心',
  '我的',
  '个人',
  '库里',
  '笔记',
  '资料',
  '差异',
  '区别',
  '对比',
]);

function tokenizeQuery(text: string): string[] {
  const lower = text.toLowerCase();
  const tokens = new Set<string>();

  for (const hint of DOMAIN_HINTS) {
    if (lower.includes(hint)) tokens.add(hint);
  }

  // English / alphanumeric terms
  const latinMatches = lower.match(/[a-z0-9][a-z0-9_-]{1,}/g) || [];
  for (const w of latinMatches) {
    if (!STOP_WORDS.has(w)) tokens.add(w);
  }

  // Chinese runs: extract meaningful 2-gram and 3-gram chunks so unspaced Chinese queries match accurately!
  const zhRuns = lower.match(/[\u4e00-\u9fa5]{2,}/g) || [];
  for (const run of zhRuns) {
    if (run.length <= 4 && !STOP_WORDS.has(run)) {
      tokens.add(run);
    }
    for (let i = 0; i <= run.length - 2; i++) {
      const bi = run.slice(i, i + 2);
      if (!STOP_WORDS.has(bi)) tokens.add(bi);
      if (i <= run.length - 3) {
        const tri = run.slice(i, i + 3);
        if (!STOP_WORDS.has(tri)) tokens.add(tri);
      }
    }
  }

  return Array.from(tokens);
}

function scoreText(haystack: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const tk of tokens) {
    if (lower.includes(tk)) {
      const isHint = DOMAIN_HINTS.includes(tk);
      score += isHint ? 5 : tk.length >= 3 ? 3 : 2;
    }
  }
  return score;
}

const MIN_RELEVANCE_SCORE = 4;

export function extractSourceSnippet(
  source: SourceItem,
  query = ''
): { quote: string; locatorLabel: string } {
  const tokens = tokenizeQuery(query);

  if (source.sections && source.sections.length > 0) {
    let bestQuote = '';
    let bestLocator = '';
    let bestScore = -1;
    for (const sec of source.sections) {
      for (let idx = 0; idx < sec.paragraphs.length; idx++) {
        const p = sec.paragraphs[idx];
        const sc = scoreText(`${sec.heading} ${p.text}`, tokens);
        if (sc > bestScore) {
          bestScore = sc;
          bestQuote = p.text;
          bestLocator = `${sec.heading} · 第 ${idx + 1} 段`;
        }
      }
    }
    if (bestQuote) return { quote: bestQuote, locatorLabel: bestLocator };
  }

  if (source.pdfPages && source.pdfPages.length > 0) {
    let bestQuote = '';
    let bestLocator = '';
    let bestScore = -1;
    for (const pg of source.pdfPages) {
      for (let idx = 0; idx < pg.paragraphs.length; idx++) {
        const p = pg.paragraphs[idx];
        const sc = scoreText(`${pg.heading} ${p.text}`, tokens);
        if (sc > bestScore) {
          bestScore = sc;
          bestQuote = p.text;
          bestLocator = `第 ${pg.pageNumber} 页 · 第 ${idx + 1} 段`;
        }
      }
    }
    if (bestQuote) return { quote: bestQuote, locatorLabel: bestLocator };
  }

  if (source.video && source.video.transcript.length > 0) {
    let bestQuote = '';
    let bestLocator = '';
    let bestScore = -1;
    for (const tr of source.video.transcript) {
      const sc = scoreText(tr.text, tokens);
      if (sc > bestScore) {
        bestScore = sc;
        bestQuote = tr.text;
        bestLocator = `${formatSeconds(tr.startSec)}–${formatSeconds(tr.endSec)} · 转录片段`;
      }
    }
    if (bestQuote) return { quote: bestQuote, locatorLabel: bestLocator };
  }

  return {
    quote: source.preview?.overview.summary || source.title,
    locatorLabel: '资料概览',
  };
}

export function extractNoteSnippet(
  note: NoteDocument,
  query = ''
): { quote: string; locatorLabel: string } {
  const tokens = tokenizeQuery(query);
  // Item 02: Always read formal note.content ONLY (never unsaved workingDraft!)
  const lines = note.content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 8 && !l.startsWith('#') && !l.startsWith('| :---'));
  let bestLine = lines[0] || note.title;
  let bestScore = -1;
  for (const line of lines) {
    const sc = scoreText(line, tokens);
    if (sc > bestScore) {
      bestScore = sc;
      bestLine = line;
    }
  }
  const cleanLine = bestLine.replace(/^[-*>\d.\s]+/, '').replace(/\*\*/g, '');
  return {
    quote: cleanLine.slice(0, 180),
    locatorLabel: note.status === 'formal' ? `正式笔记 v${note.currentVersion}` : '笔记草稿',
  };
}

export function resolveScopedMatches(
  state: KnowviaState,
  opts: {
    scope: AgentScope;
    contextType: 'source' | 'topic' | 'global';
    contextId?: string;
    sourceId?: string;
    topicId?: string;
    selectedSourceIds?: string[];
    anchor?: AnchorLocator | null;
    query: string;
  }
): ScopedContextResult {
  const activeSources = state.sources.filter((s) => !s.deletedAt);
  // Item 02: Research & retrieval ONLY read formally saved notes (`status === 'formal'`) and their formal `title`/`content`!
  const formalNotes = state.notes.filter((n) => n.status === 'formal');

  // 1. STRICT SINGLE-SOURCE SCOPE (Item 03: Zero cross-source or cross-note leakage!)
  if (opts.scope === 'source') {
    const targetSrcId =
      opts.sourceId ||
      (opts.contextType === 'source' ? opts.contextId : undefined) ||
      opts.anchor?.sourceId ||
      opts.selectedSourceIds?.[0];
    const targetSrc = activeSources.find((s) => s.id === targetSrcId);
    const matchedSources = targetSrc ? [targetSrc] : [];
    const validAnchor =
      opts.anchor && (!targetSrcId || opts.anchor.sourceId === targetSrcId) ? opts.anchor : null;
    const queryBundle = `${opts.query} ${validAnchor?.quote || ''}`;
    const citations: EvidenceCitation[] = [];

    if (validAnchor) {
      citations.push({
        id: genId('cit'),
        index: 1,
        sourceScope: 'personal_source',
        targetId: validAnchor.sourceId,
        title: validAnchor.sourceTitle,
        locatorLabel: validAnchor.locatorLabel,
        quote: validAnchor.quote,
      });
    }
    if (targetSrc) {
      const snip = extractSourceSnippet(targetSrc, queryBundle);
      const alreadySame = citations.some((c) => c.quote === snip.quote);
      if (!alreadySame) {
        citations.push({
          id: genId('cit'),
          index: citations.length + 1,
          sourceScope: 'personal_source',
          targetId: targetSrc.id,
          title: targetSrc.title,
          locatorLabel: snip.locatorLabel,
          quote: snip.quote,
        });
      }
    }

    return {
      scopeLabel: targetSrc
        ? `仅当前资料《${targetSrc.title.slice(0, 26)}${targetSrc.title.length > 26 ? '…' : ''}》`
        : '仅当前资料',
      matchedSources,
      matchedNotes: [],
      citations,
      webUsed: false,
      isStrictlySingleSource: true,
      insufficientEvidence: !targetSrc && !validAnchor,
    };
  }

  const queryBundle = `${opts.query} ${opts.anchor?.quote || ''}`;
  const tokens = tokenizeQuery(queryBundle);

  // 2. PUBLIC WEB ONLY
  if (opts.scope === 'web') {
    const focusTitle = opts.query.trim().slice(0, 24) || '当前检索主题';
    return {
      scopeLabel: '仅公开网络检索（未读取个人笔记）',
      matchedSources: [],
      matchedNotes: [],
      citations: [
        {
          id: genId('cit'),
          index: 1,
          sourceScope: 'public_web',
          title: `公开网络检索摘要：${focusTitle}`,
          locatorLabel: '公开网络（原型模拟）',
          quote: `围绕「${focusTitle}」检索公开资料所得参考摘要（原型演示数据）。`,
          url: 'https://example.org/knowvia-web-demo',
        },
      ],
      webUsed: true,
      isStrictlySingleSource: false,
      insufficientEvidence: false,
    };
  }

  // 3. TOPIC SCOPE (Item 04: Exact same membership rule as TopicView — NEVER uses recommendedTopicIds!)
  if (opts.scope === 'topic') {
    const resolvedTopicId =
      opts.topicId ||
      (opts.contextType === 'topic' ? opts.contextId : undefined) ||
      (() => {
        const src = activeSources.find((s) => s.id === (opts.sourceId || opts.anchor?.sourceId));
        return src?.topicIds[0];
      })();

    const topic = state.topics.find((t) => t.id === resolvedTopicId);
    const candidateSources = resolvedTopicId
      ? getTopicMemberSources(state.sources, state.topics, resolvedTopicId, true)
      : [];
    const candidateNotes = resolvedTopicId
      ? getTopicMemberNotes(formalNotes, state.topics, resolvedTopicId, true)
      : [];

    if (candidateSources.length === 0 && candidateNotes.length === 0) {
      return {
        scopeLabel: topic ? `专题「${topic.name}」内资料与笔记` : '当前专题内资料与笔记',
        matchedSources: [],
        matchedNotes: [],
        citations: [],
        webUsed: false,
        isStrictlySingleSource: false,
        insufficientEvidence: true,
      };
    }

    const rankedSources = [...candidateSources]
      .sort((a, b) => {
        const sa = scoreText(
          `${a.title} ${a.preview?.overview.summary || ''} ${(a.sections || [])
            .map((s) => s.heading)
            .join(' ')}`,
          tokens
        );
        const sb = scoreText(
          `${b.title} ${b.preview?.overview.summary || ''} ${(b.sections || [])
            .map((s) => s.heading)
            .join(' ')}`,
          tokens
        );
        return sb - sa;
      })
      .slice(0, 3);

    const rankedNotes = [...candidateNotes]
      .sort(
        (a, b) =>
          scoreText(`${b.title} ${b.content}`, tokens) -
          scoreText(`${a.title} ${a.content}`, tokens)
      )
      .slice(0, 2);

    const citations: EvidenceCitation[] = [];
    if (opts.anchor && candidateSources.some((s) => s.id === opts.anchor!.sourceId)) {
      citations.push({
        id: genId('cit'),
        index: 1,
        sourceScope: 'personal_source',
        targetId: opts.anchor.sourceId,
        title: opts.anchor.sourceTitle,
        locatorLabel: opts.anchor.locatorLabel,
        quote: opts.anchor.quote,
      });
    }
    for (const s of rankedSources) {
      if (citations.some((c) => c.targetId === s.id)) continue;
      const snip = extractSourceSnippet(s, queryBundle);
      citations.push({
        id: genId('cit'),
        index: citations.length + 1,
        sourceScope: 'personal_source',
        targetId: s.id,
        title: s.title,
        locatorLabel: snip.locatorLabel,
        quote: snip.quote,
      });
    }
    for (const n of rankedNotes) {
      const snip = extractNoteSnippet(n, queryBundle);
      citations.push({
        id: genId('cit'),
        index: citations.length + 1,
        sourceScope: 'personal_note',
        targetId: n.id,
        title: `你的正式笔记《${n.title}》`,
        locatorLabel: snip.locatorLabel,
        quote: snip.quote,
      });
    }

    return {
      scopeLabel: topic ? `专题「${topic.name}」内资料与笔记` : '当前专题内资料与笔记',
      matchedSources: rankedSources,
      matchedNotes: rankedNotes,
      citations,
      webUsed: false,
      isStrictlySingleSource: false,
      insufficientEvidence: false,
    };
  }

  // 4. PERSONAL OR HYBRID SCOPE (Item 06: Accurate Chinese/English matching + explicit insufficient evidence!)
  const explicitIds = new Set(opts.selectedSourceIds || []);
  if (opts.sourceId) explicitIds.add(opts.sourceId);
  if (opts.anchor?.sourceId) explicitIds.add(opts.anchor.sourceId);

  const scoredSources = activeSources
    .map((s) => {
      const fullText = [
        s.title,
        s.domain,
        s.tags.join(' '),
        s.preview?.overview.summary || '',
        ...(s.preview?.overview.takeaways || []),
        ...(s.sections?.flatMap((sec) => [sec.heading, ...sec.paragraphs.map((p) => p.text)]) || []),
        ...(s.pdfPages?.flatMap((pg) => [pg.heading, ...pg.paragraphs.map((p) => p.text)]) || []),
        ...(s.video?.transcript.map((t) => t.text) || []),
      ].join(' ');
      const titleBoost = scoreText(s.title, tokens) * 2;
      const bonus = explicitIds.has(s.id) ? 60 : 0;
      return { item: s, score: bonus + titleBoost + scoreText(fullText, tokens) };
    })
    .sort((a, b) => b.score - a.score);

  const scoredNotes = formalNotes
    .map((n) => {
      const titleBoost = scoreText(n.title, tokens) * 2;
      return {
        item: n,
        score: titleBoost + scoreText(`${n.title} ${n.content}`, tokens),
      };
    })
    .sort((a, b) => b.score - a.score);

  const relevantSources = scoredSources
    .filter((x) => x.score >= MIN_RELEVANCE_SCORE)
    .slice(0, 3)
    .map((x) => x.item);

  const relevantNotes = scoredNotes
    .filter((x) => x.score >= MIN_RELEVANCE_SCORE)
    .slice(0, 2)
    .map((x) => x.item);

  // Item 06b: When query is unrelated to workspace (both sources & notes below threshold and no anchor), return insufficientEvidence!
  if (relevantSources.length === 0 && relevantNotes.length === 0 && !opts.anchor) {
    return {
      scopeLabel:
        opts.scope === 'personal'
          ? '仅检索我的个人资料库与正式笔记'
          : '全局混合检索（个人库 + 公开网络）',
      matchedSources: [],
      matchedNotes: [],
      citations: [],
      webUsed: false,
      isStrictlySingleSource: false,
      insufficientEvidence: true,
    };
  }

  const citations: EvidenceCitation[] = [];
  if (opts.anchor) {
    citations.push({
      id: genId('cit'),
      index: 1,
      sourceScope: 'personal_source',
      targetId: opts.anchor.sourceId,
      title: opts.anchor.sourceTitle,
      locatorLabel: opts.anchor.locatorLabel,
      quote: opts.anchor.quote,
    });
  }
  // Put matching formal notes prominently alongside matching sources!
  for (const n of relevantNotes) {
    const snip = extractNoteSnippet(n, queryBundle);
    citations.push({
      id: genId('cit'),
      index: citations.length + 1,
      sourceScope: 'personal_note',
      targetId: n.id,
      title: `你的正式笔记《${n.title}》`,
      locatorLabel: snip.locatorLabel,
      quote: snip.quote,
    });
  }
  for (const s of relevantSources) {
    if (citations.some((c) => c.targetId === s.id)) continue;
    const snip = extractSourceSnippet(s, queryBundle);
    citations.push({
      id: genId('cit'),
      index: citations.length + 1,
      sourceScope: 'personal_source',
      targetId: s.id,
      title: s.title,
      locatorLabel: snip.locatorLabel,
      quote: snip.quote,
    });
  }

  return {
    scopeLabel:
      opts.scope === 'personal'
        ? '仅检索我的个人资料库与正式笔记'
        : '全局混合检索（个人库 + 公开网络）',
    matchedSources: relevantSources,
    matchedNotes: relevantNotes,
    citations,
    webUsed: opts.scope === 'hybrid',
    isStrictlySingleSource: false,
    insufficientEvidence: false,
  };
}

export function buildScopedAssistantMessage(
  state: KnowviaState,
  conv: AgentConversation,
  cleanText: string,
  anchor: AnchorLocator | null,
  now: string
): AgentMessage {
  const resolved = resolveScopedMatches(state, {
    scope: conv.scope,
    contextType: conv.contextType,
    contextId: conv.contextId,
    sourceId: conv.contextType === 'source' ? conv.contextId : anchor?.sourceId,
    topicId: conv.contextType === 'topic' ? conv.contextId : undefined,
    selectedSourceIds: conv.selectedSourceIds,
    anchor,
    query: cleanText,
  });

  const enabledMemories = state.memories.filter((m) => m.enabled);
  const wantsTable = enabledMemories.some((m) => m.title.includes('对比表格'));

  // Item 06b: Explicit insufficient evidence response with ZERO unrelated citations!
  if (resolved.insufficientEvidence) {
    const replyText =
      `**当前个人库证据不足（未强行拼接无关资料）：**\n\n` +
      `在 **${resolved.scopeLabel}** 中，未检索到与「${cleanText.slice(0, 40)}」直接相关的个人资料或已确认的正式笔记。\n\n` +
      `- 为避免张冠李戴或编造出处，本次未附加任何无关专题的引用。\n` +
      `- **建议下一步**：\n` +
      `  1. 先通过「导入资料」收集该主题的网页、PDF 或视频；\n` +
      `  2. 若你在某专题中看到“AI 推荐待整理”条目，请先在收件箱明确归类到该专题后再进行专题研究；\n` +
      `  3. 或在上方显式切换为「公开网络」范围进行外部检索。`;

    return {
      id: genId('msg'),
      role: 'assistant',
      content: replyText,
      createdAt: now,
      citations: [],
      modelLabel:
        conv.modelTier === 'fast'
          ? '快速模式 · 平台默认（模拟）'
          : conv.modelTier === 'deep'
          ? '深入模式 · 平台默认（模拟）'
          : '自动档 · 平台默认（模拟）',
      contextUsed: {
        scopeLabel: resolved.scopeLabel,
        sourceNames: [],
        noteNames: [],
        memoryLabels: enabledMemories.map((m) => m.title),
        webUsed: false,
      },
    };
  }

  const primaryCit = resolved.citations[0];
  const secondaryCit = resolved.citations[1];

  let replyText = '';

  if (anchor && (!conv.contextId || conv.scope !== 'source' || anchor.sourceId === conv.contextId)) {
    replyText += `**针对你选中的原文片段（${anchor.sourceTitle.slice(0, 32)} · ${anchor.locatorLabel}）解析如下：**\n\n`;
    replyText += `- **【来源事实】**选段核心指出：「${anchor.quote.slice(0, 120)}${anchor.quote.length > 120 ? '…' : ''}」[1]\n`;
    if (resolved.isStrictlySingleSource) {
      if (secondaryCit) {
        replyText += `- **【同篇上下文补充】**结合本文另一处关键论述（${secondaryCit.locatorLabel}），两者共同构成该方案的边界条件 [2]。\n`;
      }
      replyText += `\n> 当前参考范围已锁定在 **${resolved.scopeLabel}**，未混入其他专题资料或外部笔记。如需对照全库，请在上方显式切换范围。`;
    } else if (resolved.matchedNotes.length > 0) {
      const noteCit = resolved.citations.find((c) => c.sourceScope === 'personal_note');
      replyText += `- **【跨源综合】**结合你的正式笔记《${resolved.matchedNotes[0].title}》，这段论述与你已沉淀的观点形成了直接呼应或补充${noteCit ? ` [${noteCit.index}]` : ''}。\n`;
    }
  } else if (resolved.isStrictlySingleSource && primaryCit) {
    replyText += `基于 **${resolved.scopeLabel}** 为你解答（严格限定单篇，不混入其他来源）：\n\n`;
    replyText += `- **【来源事实】**本文（${primaryCit.locatorLabel}）原文提到：「${primaryCit.quote.slice(0, 140)}${primaryCit.quote.length > 140 ? '…' : ''}」[1]\n`;
    if (secondaryCit) {
      replyText += `- **【同篇补充】**同一资料中（${secondaryCit.locatorLabel}）还指出：「${secondaryCit.quote.slice(0, 110)}…」[2]\n`;
    }
    replyText += `\n> 如需结合其他资料或你的个人笔记对比，请在上方显式扩大范围。`;
  } else {
    replyText += `围绕「${cleanText.slice(0, 36)}${cleanText.length > 36 ? '…' : ''}」，基于 **${resolved.scopeLabel}** 检索到以下相关证据（原型模拟检索）：\n\n`;

    if (wantsTable && resolved.citations.length > 0) {
      replyText += `（已参考你启用的偏好：**使用对比表格梳理要点**）\n\n| 证据来源 | 核心要点与定位 | 证据类型 |\n| :--- | :--- | :--- |\n`;
      for (const c of resolved.citations.slice(0, 3)) {
        const kind =
          c.sourceScope === 'personal_note'
            ? '个人正式笔记'
            : c.sourceScope === 'public_web'
            ? '公开网络'
            : '来源事实';
        replyText += `| ${c.title.slice(0, 28)} [${c.index}] | ${c.quote.slice(0, 62)}…（${c.locatorLabel}） | ${kind} |\n`;
      }
      replyText += `\n- **【AI 推理】**如需展开更系统的多源交叉验证与证据表，可直接点击下方「升级为多步深度研究」，且当前已选范围会自动延续。\n`;
    } else if (primaryCit) {
      replyText += `- **【来源事实】**${primaryCit.title}（${primaryCit.locatorLabel}）明确提到：「${primaryCit.quote.slice(0, 120)}…」[1]\n`;
      if (secondaryCit) {
        replyText += `- **【跨源综合】**与 ${secondaryCit.title}（${secondaryCit.locatorLabel}）对照来看，两者在核心原则与落地重点上互为补充 [2]。\n`;
      }
      replyText += `- **【AI 推理】**建议针对以上关键要点补充一条结构化笔记，或在必要时显式扩大检索范围做深入核验。\n`;
    }
  }

  return {
    id: genId('msg'),
    role: 'assistant',
    content: replyText,
    createdAt: now,
    citations: resolved.citations,
    modelLabel:
      conv.modelTier === 'fast'
        ? '快速模式 · 平台默认（模拟）'
        : conv.modelTier === 'deep'
        ? '深入模式 · 平台默认（模拟）'
        : '自动档 · 平台默认（模拟）',
    contextUsed: {
      scopeLabel: resolved.scopeLabel,
      sourceNames: resolved.matchedSources.map((s) => s.title),
      noteNames: resolved.matchedNotes.map((n) => n.title),
      memoryLabels: enabledMemories.map((m) => m.title),
      webUsed: resolved.webUsed,
    },
  };
}

export function buildScopedResearchDraft(
  state: KnowviaState,
  params: {
    taskId: string;
    title: string;
    prompt: string;
    scope: AgentScope;
    topicId?: string;
    sourceId?: string;
    selectedSourceIds?: string[];
    anchor?: AnchorLocator | null;
    modelTier: ModelTier;
    conversationId?: string;
    startImmediately?: boolean;
    now: string;
  }
): ResearchTask {
  const resolved = resolveScopedMatches(state, {
    scope: params.scope,
    contextType:
      params.sourceId || params.scope === 'source'
        ? 'source'
        : params.topicId || params.scope === 'topic'
        ? 'topic'
        : 'global',
    contextId: params.scope === 'source' ? params.sourceId : params.topicId,
    sourceId: params.sourceId,
    topicId: params.topicId,
    selectedSourceIds: params.selectedSourceIds,
    anchor: params.anchor,
    query: `${params.title} ${params.prompt}`,
  });

  const enabledMemories = state.memories.filter((m) => m.enabled);
  const srcListLabel =
    resolved.matchedSources.length > 0
      ? resolved.matchedSources.map((s) => `《${s.title.slice(0, 22)}》`).join('、')
      : resolved.scopeLabel;

  const planSteps = [
    {
      id: genId('ps'),
      title:
        params.scope === 'source'
          ? '精读并拆解当前锁定资料的核心论点'
          : `在「${resolved.scopeLabel}」内检索已归属成员资料`,
      description:
        params.scope === 'source'
          ? `严格限定于 ${srcListLabel}（含选中锚点），不越界引入其他专题资料。`
          : resolved.matchedSources.length > 0 || resolved.matchedNotes.length > 0
          ? `围绕 ${srcListLabel}${resolved.matchedNotes.length ? ` 及正式笔记《${resolved.matchedNotes[0].title}》` : ''} 提取关键片段（不含未确认推荐的收件箱条目）。`
          : '当前专题暂未收录相关正式资料或笔记，执行前建议先在收件箱确认归类或显式扩大检索范围。',
      included: true,
    },
    {
      id: genId('ps'),
      title: '抽取关键证据并锁定原文段落/页码锚点',
      description: '逐条核对量化指标、边界条件与原文定位，确保每条结论都可点击回溯。',
      included: true,
    },
    {
      id: genId('ps'),
      title:
        params.scope === 'source'
          ? '梳理全文结构、前提假设与潜在局限'
          : '交叉核对多源观点重叠、补充与分歧',
      description:
        params.scope === 'source'
          ? '标注明确事实与作者推断边界；如需对照个人库旧笔记，可在计划中显式扩大范围。'
          : '显式区分「来源事实 / 跨源综合 / AI 推理」，避免把推断当成原文事实。',
      included: true,
    },
    {
      id: genId('ps'),
      title: '起草可溯源研究报告草稿（待人工审阅转正）',
      description: enabledMemories.some((m) => m.title.includes('对比表格'))
        ? '按你启用的表格偏好生成结构化对比草稿，所有编号支持点击核验。'
        : '生成分段清晰的可核验研究报告草稿，所有编号支持点击回溯原文。',
      included: true,
    },
  ];

  const steps: ResearchTask['steps'] = planSteps.map((ps, idx) => ({
    id: genId('st'),
    index: idx + 1,
    title: ps.title,
    description: ps.description,
    status: params.startImmediately && idx === 0 ? 'running' : 'pending',
    toolName:
      idx === 0
        ? params.scope === 'source'
          ? 'inspect_single_source'
          : 'search_scoped_library'
        : idx === 1
        ? 'extract_anchored_evidence'
        : idx === 2
        ? 'cross_check_boundaries'
        : 'draft_structured_report',
  }));

  return {
    id: params.taskId,
    title: params.title.trim() || params.prompt.slice(0, 28),
    prompt: params.prompt,
    topicId: params.topicId,
    sourceId: params.sourceId || params.anchor?.sourceId,
    selectedSourceIds:
      params.selectedSourceIds || resolved.matchedSources.map((s) => s.id),
    attachedAnchor: params.anchor || undefined,
    conversationId: params.conversationId,
    scope: params.scope,
    modelTier: params.modelTier,
    modelUsed:
      params.modelTier === 'fast'
        ? 'Knowvia 平台默认 · 快速模型（模拟）'
        : 'Knowvia 平台默认 · 深入研究模型（模拟）',
    status: params.startImmediately ? 'running' : 'planning',
    createdAt: params.now,
    updatedAt: params.now,
    planSteps,
    steps,
    directives: [],
    usedMemoryIds: enabledMemories.map((m) => m.id),
    usedNoteIds: resolved.matchedNotes.map((n) => n.id),
    reportTitle: `${params.title.trim() || '专题研究报告'}（草稿）`,
    citations: resolved.citations,
    reportBlocks: [],
  };
}

export function buildScopedCompletedReportBlocks(
  task: ResearchTask,
  stateSnap: KnowviaState
): ReportBlock[] {
  const enabledMems = stateSnap.memories.filter((m) => m.enabled);
  const useTable = enabledMems.some((m) => m.title.includes('对比表格'));
  const citIds = task.citations.map((c) => c.id);
  const appliedDirs = task.directives.filter((d) => d.status === 'applied');
  const primary = task.citations[0];
  const secondary = task.citations[1];

  if (!primary) {
    return [
      {
        id: genId('rb'),
        kind: 'heading',
        level: 2,
        text: '一、研究范围核查结果：证据不足',
      },
      {
        id: genId('rb'),
        kind: 'callout',
        provenance: 'ai_inference',
        citationIds: [],
        text: `在当前限定范围内未检索到与「${task.title}」直接匹配的已归属资料或正式笔记。为保证可溯源性，本草稿未引入无关专题内容；建议先补充或归类相关资料，或扩大检索范围后重新研究。`,
      },
    ];
  }

  const blocks: ReportBlock[] = [
    {
      id: genId('rb'),
      kind: 'heading',
      level: 2,
      text: '一、研究结论摘要（严格匹配已选范围）',
    },
    {
      id: genId('rb'),
      kind: 'paragraph',
      provenance: task.scope === 'source' ? 'source_fact' : 'cross_synthesis',
      citationIds: citIds.slice(0, 2),
      text: `围绕「${task.title}」，基于当前锁定范围核验显示：${primary.title}（${primary.locatorLabel}）指出「${primary.quote.slice(0, 110)}」${secondary ? `；同时结合 ${secondary.title} 的补充证据，关键差异取决于边界条件与约束前提。` : '。'}`,
    },
  ];

  if (appliedDirs.length > 0) {
    blocks.push({
      id: genId('rb'),
      kind: 'callout',
      provenance: 'cross_synthesis',
      citationIds: citIds.slice(0, 2),
      text: `【已融合你的运行中补充指令】${appliedDirs.map((d) => `“${d.text}”`).join('；')}——已在安全节点增量生效并复用前序已完成产物。`,
    });
  }

  if (useTable && task.citations.length > 0) {
    blocks.push(
      {
        id: genId('rb'),
        kind: 'heading',
        level: 2,
        text: '二、证据要点与来源核验表',
      },
      {
        id: genId('rb'),
        kind: 'table',
        table: {
          headers: ['证据来源', '核心摘录与立场', '定位锚点'],
          rows: task.citations.slice(0, 3).map((cit) => ({
            cells: [
              cit.title,
              cit.quote.slice(0, 96) + (cit.quote.length > 96 ? '…' : ''),
              cit.locatorLabel,
            ],
            provenance: 'source_fact',
            citationIds: [cit.id],
          })),
        },
      }
    );
  }

  blocks.push({
    id: genId('rb'),
    kind: 'callout',
    provenance: 'ai_inference',
    citationIds: citIds.slice(0, 1),
    text: '【AI 推理与行动建议】本报告目前为草稿态，点击「采纳到草稿」或「保存为正式笔记」后，所有 [1] 等编号都将保留可点击核验与返回原文能力；长期习惯不会因一次保存而自动绑定，将由你单独确认。',
  });

  return blocks;
}
