import React, { useState } from 'react';
import { useKnowvia } from '../services/knowviaStore';
import { ContextAiPane } from './ContextAiPane';

const VIEWS_WITH_EMBEDDED_AI_RAIL = new Set(['reader', 'notes', 'topic', 'task_detail', 'chat']);

export const AgentPanel: React.FC = () => {
  const { route, agentDrawerOpen, setAgentDrawerOpen } = useKnowvia();
  const [width, setWidth] = useState(380);

  // Never spawn a 4th column on views that already have a unified contextual right rail!
  if (!agentDrawerOpen || VIEWS_WITH_EMBEDDED_AI_RAIL.has(route.view)) return null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (mv: MouseEvent) => {
      const next = Math.min(520, Math.max(320, startW + (startX - mv.clientX)));
      setWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="fixed inset-y-0 right-0 z-30 lg:relative lg:inset-auto lg:z-auto max-w-[92vw] h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col shadow-[var(--shadow-lg)] lg:shadow-none shrink-0"
    >
      <div
        onMouseDown={startResize}
        title="拖拽调整面板宽度"
        className="hidden lg:block absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize hover:bg-[var(--accent)]/30 transition z-10"
      />
      <ContextAiPane showCloseButton onClose={() => setAgentDrawerOpen(false)} />
    </aside>
  );
};
