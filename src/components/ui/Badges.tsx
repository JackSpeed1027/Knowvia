import React from 'react';
import {
  FileText,
  Globe,
  PlayCircle,
  FileCode2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { ParseStatus, AiStatus, SourceType, RelationType, ProvenanceType } from '../../domain/types';
import { provenanceMeta } from '../../utils/helpers';

export const SourceTypeBadge: React.FC<{ type: SourceType; compact?: boolean }> = ({ type, compact }) => {
  const map: Record<SourceType, { label: string; icon: React.ReactNode }> = {
    pdf: { label: 'PDF 论文', icon: <FileText className="w-3.5 h-3.5" /> },
    web: { label: '网页文章', icon: <Globe className="w-3.5 h-3.5" /> },
    video: { label: '视频课程', icon: <PlayCircle className="w-3.5 h-3.5" /> },
    doc: { label: '文档', icon: <FileCode2 className="w-3.5 h-3.5" /> },
  };
  const item = map[type];
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
      {item.icon}
      {!compact && <span>{item.label}</span>}
    </span>
  );
};

export const ParseStatusBadge: React.FC<{ status: ParseStatus }> = ({ status }) => {
  switch (status) {
    case 'parsing':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--synth-bg)] text-[var(--synth-text)]">
          <Loader2 className="w-3 h-3 animate-spin" />
          解析中
        </span>
      );
    case 'parsed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--fact-bg)] text-[var(--fact-text)]">
          <CheckCircle2 className="w-3 h-3" />
          已解析
        </span>
      );
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--infer-bg)] text-[var(--infer-text)]">
          <AlertTriangle className="w-3 h-3" />
          部分可用
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-text)]">
          <XCircle className="w-3 h-3" />
          解析失败
        </span>
      );
  }
};

export const AiStatusBadge: React.FC<{ status: AiStatus }> = ({ status }) => {
  switch (status) {
    case 'queued':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-muted)]">
          <Clock className="w-3 h-3" />
          AI 排队中
        </span>
      );
    case 'analyzing':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
          <Loader2 className="w-3 h-3 animate-spin" />
          AI 分析中
        </span>
      );
    case 'ready':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
          <Sparkles className="w-3 h-3" />
          AI 已就绪
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-text)]">
          <XCircle className="w-3 h-3" />
          AI 暂不可用
        </span>
      );
  }
};

export const RelationTypeBadge: React.FC<{ type: RelationType }> = ({ type }) => {
  const map: Record<RelationType, { label: string; cls: string }> = {
    prerequisite: {
      label: '前置铺垫',
      cls: 'bg-[var(--synth-bg)] text-[var(--synth-text)]',
    },
    complementary: {
      label: '内容互补',
      cls: 'bg-[var(--fact-bg)] text-[var(--fact-text)]',
    },
    conflict: {
      label: '观点分歧',
      cls: 'bg-[var(--infer-bg)] text-[var(--infer-text)]',
    },
    similar: {
      label: '主题相似',
      cls: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    },
    overlap: {
      label: '重叠冗余',
      cls: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
    },
  };
  const info = map[type];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${info.cls}`}>
      {info.label}
    </span>
  );
};

export const ProvenanceBadge: React.FC<{ type: ProvenanceType; compact?: boolean }> = ({ type, compact }) => {
  const meta = provenanceMeta(type);
  return (
    <span
      title={meta.description}
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${meta.className}`}
    >
      {compact ? meta.short : meta.label}
    </span>
  );
};
