import React from 'react';
import {
  FileText,
  Globe,
  PlayCircle,
  FileCode2,
  Stethoscope,
  HeartPulse,
  Activity,
  Microscope,
  Compass,
  Cpu,
  Folder,
  BookMarked,
  Scale,
  Briefcase,
  Play,
} from 'lucide-react';
import { SourceItem, SourceType } from '../../domain/types';
import { formatSeconds } from '../../utils/helpers';

export const SourceIconTile: React.FC<{
  type: SourceType;
  size?: 'sm' | 'md' | 'lg';
}> = ({ type, size = 'md' }) => {
  const styles: Record<SourceType, { bg: string; color: string; icon: React.ReactNode; label: string }> = {
    pdf: {
      bg: 'rgba(196, 61, 91, 0.11)',
      color: '#B83250',
      icon: <FileText className={size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />,
      label: 'PDF 论文',
    },
    web: {
      bg: 'rgba(56, 84, 176, 0.11)',
      color: '#3854B0',
      icon: <Globe className={size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />,
      label: '网页文章',
    },
    video: {
      bg: 'rgba(212, 95, 28, 0.12)',
      color: '#C75314',
      icon: <PlayCircle className={size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />,
      label: '视频课程',
    },
    doc: {
      bg: 'rgba(109, 72, 214, 0.11)',
      color: '#6D48D6',
      icon: <FileCode2 className={size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />,
      label: '文档',
    },
  };

  const s = styles[type];
  const dim =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : 'w-9 h-9 rounded-xl';

  return (
    <div
      style={{ backgroundColor: s.bg, color: s.color }}
      className={`${dim} flex items-center justify-center shrink-0`}
      title={s.label}
    >
      {s.icon}
    </div>
  );
};

/**
 * Crisp, offline-safe visual cover thumbnails for Videos, Academic PDFs, and Featured Articles.
 * Makes source format immediately recognizable at a glance without relying on flaky external URLs.
 */
export const SourceCoverThumb: React.FC<{
  source: SourceItem;
  variant?: 'compact' | 'card';
}> = ({ source, variant = 'compact' }) => {
  const isCard = variant === 'card';
  const boxCls = isCard
    ? 'w-full h-[132px] rounded-xl'
    : 'w-[96px] h-[64px] rounded-xl shrink-0';

  if (source.type === 'video') {
    const duration = source.video ? formatSeconds(source.video.durationSec) : '视频';
    return (
      <div
        className={`${boxCls} relative overflow-hidden bg-gradient-to-br from-[#232735] via-[#2c3448] to-[#1a1d26] text-white flex flex-col justify-between p-2.5 select-none border border-black/10`}
      >
        {/* Subtle decorative audio/chapter wave lines */}
        <div className="absolute inset-0 opacity-20 pointer-events-none">
          <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-[#e07a3f] blur-xl" />
          <div className="absolute left-2 bottom-2 flex items-end gap-0.5 h-5">
            {[40, 80, 55, 100, 65, 35, 75].map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className="w-0.5 rounded-full bg-white/70"
              />
            ))}
          </div>
        </div>
        <div className="relative z-10 flex items-center justify-between">
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/35 text-white/90">
            VIDEO
          </span>
        </div>
        <div className="relative z-10 flex items-center justify-center my-auto">
          <div
            className={`${
              isCard ? 'w-10 h-10' : 'w-7 h-7'
            } rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/25`}
          >
            <Play className={`${isCard ? 'w-4 h-4' : 'w-3 h-3'} fill-white text-white ml-0.5`} />
          </div>
        </div>
        <div className="relative z-10 flex justify-end">
          <span className="text-[10px] font-mono-code px-1.5 py-0.2 rounded bg-black/55 text-white/95">
            {duration}
          </span>
        </div>
      </div>
    );
  }

  if (source.type === 'pdf') {
    const pageCount = source.pdfPages?.length;
    const isNejm = source.domain.toLowerCase().includes('nejm');
    const isAha = source.domain.toLowerCase().includes('circulation');
    const stripeColor = isNejm ? '#9B2226' : isAha ? '#1D4E89' : '#8C2D46';

    return (
      <div
        className={`${boxCls} relative overflow-hidden bg-[#FDFBF7] dark:bg-[#242320] border border-[var(--border-subtle)] flex flex-col justify-between p-2.5 select-none`}
      >
        <div
          style={{ backgroundColor: stripeColor }}
          className="absolute top-0 left-0 right-0 h-1.5"
        />
        <div className="pt-1 flex items-center justify-between gap-1">
          <span
            style={{ color: stripeColor }}
            className="text-[10px] font-bold tracking-wider uppercase truncate"
          >
            {isNejm ? 'NEJM' : isAha ? 'CIRCULATION' : 'JOURNAL · PDF'}
          </span>
          {pageCount && (
            <span className="text-[10px] font-mono-code text-[var(--text-muted)] shrink-0">
              {pageCount}P
            </span>
          )}
        </div>
        {/* Miniature editorial layout lines */}
        <div className="space-y-1.5 opacity-60 my-auto pt-1">
          <div className="h-1.5 w-4/5 rounded-full bg-[var(--border-strong)]" />
          <div className="h-1 w-full rounded-full bg-[var(--border-subtle)]" />
          <div className="h-1 w-3/4 rounded-full bg-[var(--border-subtle)]" />
          {isCard && (
            <div className="grid grid-cols-2 gap-1.5 pt-1.5">
              <div className="h-6 rounded bg-[var(--bg-subtle)]" />
              <div className="h-6 rounded bg-[var(--bg-subtle)]" />
            </div>
          )}
        </div>
      </div>
    );
  }

  // Web / Featured Article editorial cover
  const isMedWeb = source.domain.includes('心血管') || source.domain.includes('EBM') || source.domain.includes('uptodate');
  const tintFrom = isMedWeb ? 'from-[#eef6f1] to-[#e1efe7]' : 'from-[#eff2fb] to-[#e4eaf8]';
  const darkTint = isMedWeb ? 'dark:from-[#1d2b24] dark:to-[#18231e]' : 'dark:from-[#1e2333] dark:to-[#181c28]';
  const accentColor = isMedWeb ? '#16653f' : '#3854B0';

  return (
    <div
      className={`${boxCls} relative overflow-hidden bg-gradient-to-br ${tintFrom} ${darkTint} border border-[var(--border-subtle)] flex flex-col justify-between p-2.5 select-none`}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          style={{ color: accentColor }}
          className="text-[10px] font-semibold tracking-wide truncate"
        >
          {source.domain.slice(0, 14)}
        </span>
        <Globe style={{ color: accentColor }} className="w-3 h-3 shrink-0 opacity-75" />
      </div>
      <div className="space-y-1 my-auto">
        <div
          style={{ backgroundColor: `${accentColor}35` }}
          className="h-1.5 w-3/4 rounded-full"
        />
        <div
          style={{ backgroundColor: `${accentColor}22` }}
          className="h-1 w-11/12 rounded-full"
        />
        {isCard && (
          <div
            style={{ backgroundColor: `${accentColor}1A` }}
            className="h-1 w-2/3 rounded-full"
          />
        )}
      </div>
      <div className="text-[10px] text-[var(--text-muted)]">文章</div>
    </div>
  );
};

export const TopicIconBadge: React.FC<{
  icon?: string;
  accent: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ icon = 'folder', accent, size = 'sm' }) => {
  const iconCls =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
      ? 'w-4 h-4'
      : size === 'lg'
      ? 'w-5 h-5'
      : 'w-4 h-4';

  const renderGlyph = () => {
    switch (icon) {
      case 'stethoscope':
        return <Stethoscope className={iconCls} />;
      case 'heart-pulse':
        return <HeartPulse className={iconCls} />;
      case 'activity':
        return <Activity className={iconCls} />;
      case 'microscope':
        return <Microscope className={iconCls} />;
      case 'compass':
        return <Compass className={iconCls} />;
      case 'cpu':
        return <Cpu className={iconCls} />;
      case 'book':
        return <BookMarked className={iconCls} />;
      case 'scale':
        return <Scale className={iconCls} />;
      case 'briefcase':
        return <Briefcase className={iconCls} />;
      default:
        return <Folder className={iconCls} />;
    }
  };

  if (size === 'xs') {
    return (
      <span style={{ color: accent }} className="shrink-0 flex items-center justify-center">
        {renderGlyph()}
      </span>
    );
  }

  const box =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg'
      : size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : 'w-9 h-9 rounded-xl';

  return (
    <div
      style={{ backgroundColor: `${accent}1A`, color: accent }}
      className={`${box} flex items-center justify-center shrink-0`}
    >
      {renderGlyph()}
    </div>
  );
};

export const TOPIC_ICON_OPTIONS = [
  { id: 'folder', label: '通用专题' },
  { id: 'stethoscope', label: '医学临床' },
  { id: 'heart-pulse', label: '心血管' },
  { id: 'activity', label: '生理指标' },
  { id: 'microscope', label: '科研实验' },
  { id: 'compass', label: '行业分析' },
  { id: 'cpu', label: '技术工程' },
  { id: 'scale', label: '法学判例' },
  { id: 'briefcase', label: '职场工作' },
  { id: 'book', label: '备考读书' },
];
