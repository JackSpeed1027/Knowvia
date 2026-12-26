import React from 'react';
import { diffLines } from 'diff';

interface DiffViewerProps {
  originalText: string;
  modifiedText: string;
  originalLabel?: string;
  modifiedLabel?: string;
  mode?: 'unified' | 'split';
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  originalText,
  modifiedText,
  originalLabel = '原文',
  modifiedLabel = '修改后建议',
  mode = 'unified',
}) => {
  const parts = diffLines(originalText, modifiedText);

  if (mode === 'split') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[12.5px] font-mono-code">
        <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-surface)]">
          <div className="px-3 py-1.5 text-[11px] font-sans font-medium text-[var(--text-secondary)] bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)]">
            {originalLabel}
          </div>
          <div className="p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[380px] overflow-y-auto">
            {parts.map((part, i) => {
              if (part.added) return null;
              return (
                <div
                  key={i}
                  className={
                    part.removed
                      ? 'bg-[var(--danger-bg)] text-[var(--danger-text)] px-1.5 -mx-1.5 rounded-sm'
                      : 'text-[var(--text-secondary)]'
                  }
                >
                  {part.value}
                </div>
              );
            })}
          </div>
        </div>
        <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-surface)]">
          <div className="px-3 py-1.5 text-[11px] font-sans font-medium text-[var(--text-secondary)] bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)]">
            {modifiedLabel}
          </div>
          <div className="p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[380px] overflow-y-auto">
            {parts.map((part, i) => {
              if (part.removed) return null;
              return (
                <div
                  key={i}
                  className={
                    part.added
                      ? 'bg-[var(--fact-bg)] text-[var(--fact-text)] px-1.5 -mx-1.5 rounded-sm'
                      : 'text-[var(--text-primary)]'
                  }
                >
                  {part.value}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-surface)] text-[12.5px] font-mono-code">
      <div className="px-3 py-1.5 text-[11px] font-sans font-medium text-[var(--text-secondary)] bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] flex items-center justify-between">
        <span>
          差异对比：{originalLabel} → {modifiedLabel}
        </span>
        <span className="flex items-center gap-3">
          <span className="text-[var(--fact-text)]">+ 新增内容</span>
          <span className="text-[var(--danger-text)]">- 删除内容</span>
        </span>
      </div>
      <div className="p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[380px] overflow-y-auto">
        {parts.map((part, i) => {
          const lines = part.value.split('\n');
          return lines.map((line, j) => {
            if (j === lines.length - 1 && line === '') return null;
            const prefix = part.added ? '+ ' : part.removed ? '- ' : '  ';
            const cls = part.added
              ? 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
              : part.removed
              ? 'bg-[var(--danger-bg)] text-[var(--danger-text)] line-through opacity-80'
              : 'text-[var(--text-secondary)]';
            return (
              <div key={`${i}-${j}`} className={`px-2 -mx-2 ${cls}`}>
                {prefix}
                {line}
              </div>
            );
          });
        })}
      </div>
    </div>
  );
};
