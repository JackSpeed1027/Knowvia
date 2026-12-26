import React, { useState } from 'react';
import {
  X,
  Link2,
  Files,
  Upload,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FolderPlus,
} from 'lucide-react';
import { useKnowvia, DuplicateMatch, ImportInputItem } from '../services/knowviaStore';
import { SourceType } from '../domain/types';

export const ImportModal: React.FC = () => {
  const {
    importModalOpen,
    closeImportModal,
    importDefaultTopicId,
    state,
    importSources,
    attachSourceToTopic,
    navigate,
    pushToast,
  } = useKnowvia();

  const [tab, setTab] = useState<'url' | 'batch' | 'file'>('url');
  const [singleUrl, setSingleUrl] = useState('');
  const [singleTitle, setSingleTitle] = useState('');
  const [singleType, setSingleType] = useState<SourceType>('web');
  const [batchText, setBatchText] = useState('');
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(
    importDefaultTopicId ? [importDefaultTopicId] : []
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [mockFiles, setMockFiles] = useState<Array<{ name: string; type: SourceType }>>([]);

  React.useEffect(() => {
    if (importModalOpen) {
      setSelectedTopicIds(importDefaultTopicId ? [importDefaultTopicId] : []);
      setDuplicates([]);
    }
  }, [importModalOpen, importDefaultTopicId]);

  if (!importModalOpen) return null;

  const toggleTopic = (id: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const presetTags = ['#待精读', '#指南共识', '#方法学', '#高价值'];

  const handleLoadTestPack = () => {
    setTab('batch');
    setBatchText(
      [
        'https://www.thelancet.com/journals/lancet/hf-biomarker-2026.pdf | PDF | 2026 Lancet 心衰生物标志物分层管理研究（PDF 论文）',
        'https://www.bilibili.com/video/BV1MedStats2026 | video | 【课程】临床医学论文亚组分析与森林图 15 分钟速通',
        'https://www.uptodate.com/contents/hfref-pharmacologic-therapy-titration | web | 重复链接测试（UpToDate 已在收件箱）',
        'https://academic.oup.com/eurheartj/article/esc-hf-update-2026.pdf | pdf | 重复链接测试（已整理过的 ESC 2026 指南）',
        'https://restricted.paywall-journal.org/article/cardio-2026 | web | 受限付费墙期刊文章（模拟解析失败与恢复）',
      ].join('\n')
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const items: ImportInputItem[] = [];

    if (tab === 'url') {
      if (!singleUrl.trim()) return;
      items.push({
        url: singleUrl.trim(),
        title: singleTitle.trim() || undefined,
        type: singleType,
      });
    } else if (tab === 'batch') {
      const lines = batchText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        const [rawUrl, rawType, rawTitle] = line.split('|').map((s) => s.trim());
        const t = (rawType?.toLowerCase() as SourceType) || (rawUrl.endsWith('.pdf') ? 'pdf' : rawUrl.includes('bilibili') ? 'video' : 'web');
        items.push({
          url: rawUrl,
          type: ['pdf', 'web', 'video', 'doc'].includes(t) ? t : 'web',
          title: rawTitle,
          simulateFail: rawUrl.includes('paywall') || rawUrl.includes('restricted'),
        });
      }
    } else if (tab === 'file') {
      const filesToImport =
        mockFiles.length > 0
          ? mockFiles
          : [{ name: '2026_心衰住院患者出院随访路径.pdf', type: 'pdf' as SourceType }];
      for (const f of filesToImport) {
        items.push({
          url: `local-file://${f.name}`,
          title: f.name.replace(/\.[^.]+$/, ''),
          type: f.type,
        });
      }
    }

    if (items.length === 0) return;

    const result = importSources(items, selectedTopicIds, selectedTags);
    if (result.created.length > 0) {
      pushToast({
        kind: 'success',
        title: `已导入 ${result.created.length} 条新资料到收件箱`,
        description: '解析与 AI 分析在后台异步进行，你可以继续工作或前往收件箱查看状态。',
        actionLabel: '去收件箱',
        onAction: () => navigate({ view: 'inbox' }),
      });
    }

    if (result.duplicates.length > 0) {
      setDuplicates(result.duplicates);
    } else {
      setSingleUrl('');
      setSingleTitle('');
      setBatchText('');
      setMockFiles([]);
      closeImportModal();
      navigate({ view: 'inbox' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-[640px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-lg)] overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">导入资料到 Knowvia</h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              新资料默认进入「信息收件箱」，解析与 AI 分析异步进行，不自动静默归档
            </p>
          </div>
          <button
            type="button"
            onClick={closeImportModal}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Duplicate resolution panel */}
          {duplicates.length > 0 && (
            <div className="rounded-lg border border-[var(--infer-border)] bg-[var(--infer-bg)] p-3.5 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--infer-text)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-[var(--infer-text)]">
                    检测到 {duplicates.length} 条重复资料，已自动复用原条目（未创建重复副本）
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    原有的笔记、批注、AI 分析结果与整理状态均已保留。若该资料已整理，不会强行弹回收件箱。
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {duplicates.map((d) => {
                  const s = d.existingSource;
                  return (
                    <div
                      key={s.id}
                      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{s.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          上次导入：{s.importedAt} · 当前状态：
                          {s.organizeStatus === 'organized' ? '已整理入库' : '在收件箱待整理'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {importDefaultTopicId && !s.topicIds.includes(importDefaultTopicId) && (
                          <button
                            type="button"
                            onClick={() => attachSourceToTopic(s.id, importDefaultTopicId)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:opacity-90 flex items-center gap-1 cursor-pointer"
                          >
                            <FolderPlus className="w-3 h-3" />
                            同时关联到当前专题
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            closeImportModal();
                            navigate({ view: 'reader', entityId: s.id });
                          }}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          打开原资料
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    closeImportModal();
                    navigate({ view: 'inbox' });
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  我知道了，去收件箱查看新导入条目 →
                </button>
              </div>
            </div>
          )}

          {/* Mode tabs */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg">
              {[
                { id: 'url', label: '单个链接', icon: <Link2 className="w-3.5 h-3.5" /> },
                { id: 'batch', label: '批量链接', icon: <Files className="w-3.5 h-3.5" /> },
                { id: 'file', label: '本地文档 (PDF/MD/Word)', icon: <Upload className="w-3.5 h-3.5" /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as 'url' | 'batch' | 'file')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    tab === t.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleLoadTestPack}
              className="px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:opacity-90 flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              填入多领域测试包
            </button>
          </div>

          <form id="import-form" onSubmit={handleSubmit} className="space-y-4">
            {tab === 'url' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    网页 / 论文 / B站视频链接
                  </label>
                  <input
                    type="text"
                    required
                    value={singleUrl}
                    onChange={(e) => setSingleUrl(e.target.value)}
                    placeholder="https://...（输入已有链接可测试自动去重复用）"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      自定义标题（可选，留空自动提取）
                    </label>
                    <input
                      type="text"
                      value={singleTitle}
                      onChange={(e) => setSingleTitle(e.target.value)}
                      placeholder="例如：ESC 2026 心衰生物标志物解读"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      资料类型
                    </label>
                    <select
                      value={singleType}
                      onChange={(e) => setSingleType(e.target.value as SourceType)}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="web">网页文章</option>
                      <option value="pdf">PDF 论文</option>
                      <option value="video">视频链接</option>
                      <option value="doc">文档</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {tab === 'batch' && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  每行一个链接（可选格式：<code className="font-mono-code">链接 | 类型 | 标题</code>）
                </label>
                <textarea
                  rows={5}
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                  placeholder="粘贴多个网页、PDF 或视频链接，点击右上角「填入多领域测试包」可一键体验正常导入、解析失败与重复链接去重"
                  className="w-full px-3 py-2 text-xs font-mono-code rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {tab === 'file' && (
              <div className="border-2 border-dashed border-[var(--border-strong)] rounded-xl p-6 text-center bg-[var(--bg-subtle)]/50">
                <Upload className="w-7 h-7 mx-auto text-[var(--text-muted)] mb-2" />
                <div className="text-xs font-medium mb-1">
                  支持批量上传 PDF（含论文）、Word、Markdown、TXT
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mb-3">
                  原型环境支持选择本地文件名，或直接点击下方模拟添加示例医学论文 PDF
                </div>
                <div className="flex items-center justify-center gap-2">
                  <label className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]">
                    选择本地文件
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.md,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const list = Array.from(e.target.files || []).map((f) => ({
                          name: f.name,
                          type: (f.name.endsWith('.pdf') ? 'pdf' : 'doc') as SourceType,
                        }));
                        setMockFiles((prev) => [...prev, ...list]);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setMockFiles((prev) => [
                        ...prev,
                        { name: 'DAPA-HF_老年亚组长期随访.pdf', type: 'pdf' },
                        { name: '临床研究统计复盘草稿.md', type: 'doc' },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium cursor-pointer"
                  >
                    + 添加示例文件包
                  </button>
                </div>
                {mockFiles.length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {mockFiles.map((f, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
                      >
                        <CheckCircle2 className="w-3 h-3 text-[var(--fact-text)]" />
                        {f.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Topic pre-selection (inherits current topic if opened from Topic view) */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  预归入专题（可多选，不选则由 AI 推荐后在收件箱确认）
                </span>
                {importDefaultTopicId && (
                  <span className="text-[11px] text-[var(--accent)]">
                    已默认带入当前专题，确认前可更改
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.topics.map((t) => {
                  const active = selectedTopicIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTopic(t.id)}
                      className={`px-2.5 py-1 rounded-md text-xs transition border cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-medium'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[var(--text-muted)] mr-1">快捷标签：</span>
                {presetTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setSelectedTags((prev) =>
                          prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
                        )
                      }
                      className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                          : 'bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        </div>

        <div className="px-5 py-3 bg-[var(--bg-subtle)] border-t border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-[11px] text-[var(--text-muted)]">
            重复链接会自动复用原资料，保留已有笔记与批注
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeImportModal}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              form="import-form"
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
            >
              立即导入并后台解析
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
