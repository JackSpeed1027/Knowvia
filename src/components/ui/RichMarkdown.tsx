import React from 'react';
import { EvidenceCitation } from '../../domain/types';

function renderInline(
  text: string,
  citations?: EvidenceCitation[],
  onSelectCitation?: (cit: EvidenceCitation) => void
): React.ReactNode[] {
  // Parse **bold**, `code`, *italic*, and clickable [n] citations cleanly
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[\d+\])/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (/^\[\d+\]$/.test(part) && citations && citations.length > 0) {
      const num = Number(part.slice(1, -1));
      const matched = citations.find((c) => c.index === num);
      if (matched) {
        return (
          <button
            key={idx}
            type="button"
            title={`${matched.title} · ${matched.locatorLabel}（点击核验原句）`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectCitation?.(matched);
            }}
            className="inline-flex items-center justify-center mx-0.5 px-1.5 py-0.2 rounded text-[0.78em] font-mono-code font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white border border-[var(--accent-border)] align-baseline transition cursor-pointer"
          >
            {part}
          </button>
        );
      }
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {renderInline(part.slice(2, -2), citations, onSelectCitation)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-primary)] font-mono-code text-[0.88em] border border-[var(--border-subtle)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface RichMarkdownProps {
  content: string;
  compact?: boolean;
  citations?: EvidenceCitation[];
  onSelectCitation?: (cit: EvidenceCitation) => void;
}

export const RichMarkdown: React.FC<RichMarkdownProps> = ({
  content,
  compact = false,
  citations,
  onSelectCitation,
}) => {
  const lines = content.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      nodes.push(
        <h1
          key={i}
          className={`${compact ? 'text-lg mt-2 mb-2' : 'text-2xl mt-2 mb-3.5'} font-semibold tracking-tight leading-snug`}
        >
          {renderInline(trimmed.slice(2), citations, onSelectCitation)}
        </h1>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h2
          key={i}
          className={`${compact ? 'text-base mt-3.5 mb-1.5' : 'text-lg mt-5 mb-2.5'} font-semibold tracking-tight leading-snug`}
        >
          {renderInline(trimmed.slice(3), citations, onSelectCitation)}
        </h2>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h3
          key={i}
          className={`${compact ? 'text-sm mt-3 mb-1' : 'text-base mt-4 mb-2'} font-semibold`}
        >
          {renderInline(trimmed.slice(4), citations, onSelectCitation)}
        </h3>
      );
      i++;
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      nodes.push(<hr key={i} className="my-5 border-[var(--border-subtle)]" />);
      i++;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      nodes.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-3 border-[var(--border-strong)] pl-4 py-1.5 my-3 text-[0.94em] text-[var(--text-secondary)] bg-[var(--bg-subtle)]/65 rounded-r-lg leading-relaxed space-y-1"
        >
          {quoteLines.map((ql, qi) => (
            <div key={qi}>{renderInline(ql, citations, onSelectCitation)}</div>
          ))}
        </blockquote>
      );
      continue;
    }

    if (trimmed.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const rows = tableLines
        .filter((l) => !/^\|\s*[:\-| ]+\|$/.test(l))
        .map((l) =>
          l
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((cell) => cell.trim())
        );
      if (rows.length > 0) {
        nodes.push(
          <div
            key={`tbl-${i}`}
            className="overflow-x-auto my-3.5 rounded-xl border border-[var(--border-subtle)]"
          >
            <table className={`w-full ${compact ? 'text-xs' : 'text-sm'} border-collapse`}>
              <thead>
                <tr className="bg-[var(--bg-subtle)]">
                  {rows[0].map((h, hi) => (
                    <th
                      key={hi}
                      className="border-b border-r last:border-r-0 border-[var(--border-subtle)] px-3.5 py-2.5 text-left font-semibold text-[var(--text-primary)]"
                    >
                      {renderInline(h, citations, onSelectCitation)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.slice(1).map((r, ri) => (
                  <tr key={ri} className="bg-[var(--bg-surface)]">
                    {r.map((cell, ci) => (
                      <td
                        key={ci}
                        className="border-r last:border-r-0 border-[var(--border-subtle)] px-3.5 py-2.5 leading-relaxed align-top text-[var(--text-secondary)]"
                      >
                        {renderInline(cell, citations, onSelectCitation)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))
      ) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 my-2 space-y-1.5">
          {items.map((it, idx) => (
            <li key={idx} className="leading-[1.8]">
              {renderInline(it, citations, onSelectCitation)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s/, ''));
        i++;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 my-2 space-y-1.5">
          {items.map((it, idx) => (
            <li key={idx} className="leading-[1.8]">
              {renderInline(it, citations, onSelectCitation)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (trimmed.startsWith('<!--') && trimmed.endsWith('-->')) {
      i++;
      continue;
    }

    nodes.push(
      <p key={i} className={`${compact ? 'my-1.5 leading-[1.75]' : 'my-2 leading-[1.88]'}`}>
        {renderInline(trimmed, citations, onSelectCitation)}
      </p>
    );
    i++;
  }

  return <div className="rich-markdown">{nodes}</div>;
};
