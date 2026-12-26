import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { EvidenceCitation } from '../../domain/types';
import { RichMarkdown } from './RichMarkdown';

interface ObsidianLiveEditorProps {
  value: string;
  onChange: (next: string) => void;
  citations?: EvidenceCitation[];
  onSelectCitation?: (cit: EvidenceCitation) => void;
}

function splitMarkdownBlocks(md: string): string[] {
  const normalized = md.replace(/\r\n/g, '\n');
  const rawBlocks = normalized.split(/\n{2,}/);
  const filtered = rawBlocks.filter((b, idx) => b.trim().length > 0 || rawBlocks.length === 1 || idx === rawBlocks.length - 1);
  return filtered.length > 0 ? filtered : [''];
}

export const ObsidianLiveEditor: React.FC<ObsidianLiveEditorProps> = ({
  value,
  onChange,
  citations,
  onSelectCitation,
}) => {
  const blocks = useMemo(() => splitMarkdownBlocks(value), [value]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editingIdx !== null && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.style.height = 'auto';
      el.style.height = `${Math.max(44, el.scrollHeight)}px`;
    }
  }, [editingIdx]);

  const updateBlock = (idx: number, nextBlockText: string) => {
    const nextBlocks = [...blocks];
    nextBlocks[idx] = nextBlockText;
    onChange(nextBlocks.join('\n\n'));
  };

  const appendBlock = (snippet: string) => {
    const trimmed = value.trimEnd();
    const next = trimmed ? `${trimmed}\n\n${snippet}` : snippet;
    onChange(next);
    const nextBlocks = splitMarkdownBlocks(next);
    setEditingIdx(nextBlocks.length - 1);
  };

  return (
    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] overflow-hidden">
      {/* Subtle Live Preview Insert Strip */}
      <div className="px-4 sm:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { label: '二级标题', snippet: '## 新章节标题' },
            { label: '要点列表', snippet: '- 要点一\n- 要点二' },
            {
              label: '对比表',
              snippet: '| 维度 | 方案 A | 方案 B |\n| :--- | :--- | :--- |\n| 特点 | | |',
            },
            { label: '引用块', snippet: '> 在此记录原文摘录或思考' },
          ].map((fmt) => (
            <button
              key={fmt.label}
              type="button"
              onClick={() => appendBlock(fmt.snippet)}
              className="px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition cursor-pointer"
            >
              + {fmt.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
          行内实时预览：点击任意段落即可直接编辑 Markdown，点击 [编号] 核验原文
        </span>
      </div>

      {/* Block-level Obsidian-style Live Preview Canvas */}
      <div className="px-5 py-6 sm:px-9 sm:py-8 min-h-[460px] space-y-2 text-[15.5px]">
        {blocks.map((block, idx) => {
          const isEditing = editingIdx === idx;
          if (isEditing) {
            return (
              <div
                key={`edit-${idx}`}
                className="rounded-xl bg-[var(--bg-app)] border border-[var(--accent-border)] px-3.5 py-2.5 shadow-xs"
              >
                <textarea
                  ref={textareaRef}
                  value={block}
                  onChange={(e) => {
                    updateBlock(idx, e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.max(44, e.target.scrollHeight)}px`;
                  }}
                  onBlur={() => setEditingIdx(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingIdx(null);
                    }
                  }}
                  rows={Math.max(2, block.split('\n').length)}
                  className="w-full bg-transparent font-mono-code text-[14px] leading-[1.8] focus:outline-none resize-none text-[var(--text-primary)]"
                />
                <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]/70 text-[11px] text-[var(--text-muted)]">
                  <span>正在编辑本段 Markdown 源码（支持 **加粗**、## 标题、表格与 [编号]）</span>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setEditingIdx(null);
                    }}
                    className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                  >
                    完成预览
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={`view-${idx}`}
              role="button"
              tabIndex={0}
              onClick={() => setEditingIdx(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setEditingIdx(idx);
              }}
              title="点击此段落进行行内 Markdown 编辑"
              className="group relative rounded-xl px-2.5 -mx-2.5 py-1 hover:bg-[var(--bg-subtle)]/55 transition cursor-text border border-transparent hover:border-[var(--border-subtle)]"
            >
              {block.trim() ? (
                <RichMarkdown
                  content={block}
                  citations={citations}
                  onSelectCitation={onSelectCitation}
                />
              ) : (
                <p className="text-sm text-[var(--text-muted)] py-2">点击此处开始输入笔记内容…</p>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => appendBlock('')}
          className="mt-4 w-full py-3 rounded-xl border border-dashed border-transparent hover:border-[var(--border-subtle)] text-left px-2.5 -mx-2.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] flex items-center gap-1.5 transition cursor-text"
        >
          <Plus className="w-3.5 h-3.5" />
          点击继续写下一段…
        </button>
      </div>
    </div>
  );
};
