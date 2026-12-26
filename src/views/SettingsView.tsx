import React, { useState, useEffect } from 'react';
import {
  User,
  Cpu,
  Brain,
  Github,
  Zap,
  Database,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Trash2,
  Plus,
  Edit3,
  Check,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { SettingsTab, ModelTier } from '../domain/types';
import { DiffViewer } from '../components/ui/DiffViewer';

export const SettingsView: React.FC<{ initialTab?: SettingsTab }> = ({ initialTab }) => {
  const {
    state,
    deletedSources,
    navigate,
    logoutToAuthPage,
    resetDemoData,
    updateModelSettings,
    updateNoteEditorMode,
    addByokProvider,
    toggleByokProvider,
    deleteByokProvider,
    toggleMemory,
    updateMemory,
    deleteMemory,
    addMemory,
    acceptHabitSuggestion,
    dismissHabitSuggestion,
    openContextAgent,
    updateExportSettings,
    toggleExportItem,
    updateExportItemPath,
    resolveExportConflict,
    runExportPreview,
    addCustomQuickPrompt,
    addCustomTemplate,
    restoreSource,
    pushToast,
  } = useKnowvia();

  const [tab, setTab] = useState<SettingsTab>(initialTab || 'account');

  // BYOK form
  const [byokName, setByokName] = useState('Anthropic');
  const [byokKey, setByokKey] = useState('');
  const [byokModel, setByokModel] = useState('claude-sonnet-4');

  // Memory editing / adding
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editMemTitle, setEditMemTitle] = useState('');
  const [editMemDetail, setEditMemDetail] = useState('');
  const [newMemTitle, setNewMemTitle] = useState('');
  const [newMemDetail, setNewMemDetail] = useState('');

  // Export preview drawer
  const [previewOpen, setPreviewOpen] = useState(false);
  const [inspectConflictId, setInspectConflictId] = useState<string | null>(null);

  // Custom prompt & template
  const [newQpName, setNewQpName] = useState('');
  const [newQpPrompt, setNewQpPrompt] = useState('');
  const [newTplName, setNewTplName] = useState('');
  const [newTplContent, setNewTplContent] = useState('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'account', label: '账户与编辑偏好', icon: <User className="w-4 h-4" /> },
    { id: 'models', label: 'AI 模型与 BYOK', icon: <Cpu className="w-4 h-4" /> },
    { id: 'memory', label: 'Agent 对我的了解', icon: <Brain className="w-4 h-4" /> },
    { id: 'export', label: 'GitHub → Obsidian 导出', icon: <Github className="w-4 h-4" /> },
    { id: 'prompts', label: '快捷指令与模板', icon: <Zap className="w-4 h-4" /> },
    { id: 'data', label: '数据与回收站', icon: <Database className="w-4 h-4" /> },
  ];

  const selectedExportItems = state.exportConfig.items.filter((i) => i.selected);
  const unresolvedExportConflicts = selectedExportItems.filter(
    (i) => i.hasRemoteConflict && i.conflictResolution === 'pending'
  );

  return (
    <div className="max-w-[1080px] mx-auto px-5 sm:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">工作空间设置</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          管理模型偏好、透明可控的 Agent 长期记忆、单向 GitHub/Obsidian 导出与个人数据主权。
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Left Settings Nav */}
        <nav className="md:w-[215px] shrink-0 flex md:flex-col gap-1 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        {/* Right Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* 1. ACCOUNT & WORKSPACE PREFERENCES */}
          {tab === 'account' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4">
                <h2 className="text-base font-semibold">账户与私人工作空间隔离</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] space-y-1">
                    <div className="text-xs text-[var(--text-muted)]">当前登录用户</div>
                    <div className="font-semibold">{state.user.name}</div>
                    <div className="text-xs text-[var(--text-secondary)]">{state.user.email}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] space-y-1">
                    <div className="text-xs text-[var(--text-muted)]">私人空间状态</div>
                    <div className="font-semibold flex items-center gap-1.5 text-[var(--fact-text)]">
                      <ShieldCheck className="w-4 h-4" />
                      所有权严格隔离保护
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      资料、笔记、记忆与导出记录仅归属本人空间
                    </div>
                  </div>
                </div>
                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-xs text-[var(--text-muted)]">
                    想重新验收邮箱登录 / 注册引导界面？
                  </span>
                  <button
                    type="button"
                    onClick={logoutToAuthPage}
                    className="px-3.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    退出至登录 / 注册页
                  </button>
                </div>
              </div>

              {/* Editor Default Layout Mode Setting (User Request #3) */}
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">笔记编辑器默认排版模式</h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">
                    你也可以随时在笔记右上角「···」菜单里临时切换。
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: 'single' as const,
                      title: '单栏专注模式（默认推荐）',
                      desc: '像 Notion / 书页一样居中专注写作，可一键切换为排版阅读预览，视野更开阔。',
                    },
                    {
                      id: 'split' as const,
                      title: '左右双栏对照模式',
                      desc: '左侧编写 Markdown 源码，右侧实时同步渲染排版效果，适合高频表格与排版核对。',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateNoteEditorMode(opt.id)}
                      className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                        state.settings.defaultNoteEditorMode === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="text-sm font-semibold mb-1">{opt.title}</div>
                      <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. MODELS & BYOK (5.11) */}
          {tab === 'models' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">开箱即用 · 平台默认模型</h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      登录即可直接使用摘要、选段提问与多步研究，无需先配置 API Key，也不设复杂套餐计费门槛。
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--fact-bg)] text-[var(--fact-text)] border border-[var(--fact-border)] shrink-0">
                    已就绪
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                    默认推理档位（可在单次对话或任务中随时临时切换）
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: 'auto',
                          title: '自动（推荐默认）',
                          desc: '简单解释走快速通道，跨文献综述自动走深入模式',
                        },
                        {
                          id: 'fast',
                          title: '简单 / 快速模式',
                          desc: '低延迟响应，适合快速翻译、选段解释与日常整理',
                        },
                        {
                          id: 'deep',
                          title: '复杂 / 深入模式',
                          desc: '更强推理与交叉核对，适合多篇论文分歧综述',
                        },
                      ] as Array<{ id: ModelTier; title: string; desc: string }>
                    ).map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => updateModelSettings({ defaultModelTier: tier.id })}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                          state.settings.defaultModelTier === tier.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold mb-1">{tier.title}</div>
                        <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                          {tier.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* BYOK Section */}
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[var(--accent)]" />
                    自带 API Key（BYOK · 可选进阶）
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    可绑定多个模型服务商自有密钥自由切换。保存后界面仅显示掩码，绝不回显明文；模型切换或降级始终对用户透明。
                  </p>
                </div>

                <div className="space-y-2">
                  {state.settings.byokProviders.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          <span>{p.providerName}</span>
                          <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                            {p.keyMask}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          默认映射：{p.defaultModel} · 添加于 {p.addedAt}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleByokProvider(p.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                            p.enabled
                              ? 'bg-[var(--fact-bg)] text-[var(--fact-text)] border-[var(--fact-border)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {p.enabled ? '已启用' : '未启用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteByokProvider(p.id)}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!byokKey.trim()) return;
                    addByokProvider(byokName, byokKey, byokModel);
                    setByokKey('');
                  }}
                  className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-4 gap-2"
                >
                  <select
                    value={byokName}
                    onChange={(e) => setByokName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    <option value="Anthropic">Anthropic</option>
                    <option value="OpenAI">OpenAI</option>
                    <option value="Google Gemini">Google Gemini</option>
                    <option value="DeepSeek">DeepSeek</option>
                  </select>
                  <input
                    type="password"
                    value={byokKey}
                    onChange={(e) => setByokKey(e.target.value)}
                    placeholder="输入 API Key（保存即掩码）"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    绑定密钥
                  </button>
                </form>
                <div className="text-[11px] text-[var(--text-muted)]">
                  演示说明：原型环境下密钥仅做本地脱敏保存演示，不会向外部模型厂商发送真实请求。
                </div>
              </div>
            </div>
          )}

          {/* 3. AGENT MEMORY FLYWHEEL (5.10 B) */}
          {tab === 'memory' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold flex items-center gap-1.5">
                      <Brain className="w-4 h-4 text-[var(--accent)]" />
                      Agent 对我的了解 · 共享记忆与学习习惯反哺
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      你沉淀的正式笔记和以下偏好记忆会透明反哺后续提问与研究。你可以随时查看来源、停用、修改或删除，保证飞轮越用越准而不跑偏。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openContextAgent({ contextType: 'global' })}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    在对话中立即验证效果
                  </button>
                </div>

                {/* 4 memory layers overview */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px]">
                  {[
                    { name: '1. 对话记忆', desc: `${state.conversations.length} 条连续上下文会话` },
                    {
                      name: '2. 长期偏好与习惯',
                      desc: `${state.memories.filter((m) => m.enabled).length} 条当前生效（仅用户确认后绑定）`,
                      highlight: true,
                    },
                    {
                      name: '3. 个人知识记忆',
                      desc: `${state.notes.filter((n) => n.status === 'formal').length} 篇正式笔记自动可供引用`,
                    },
                    { name: '4. 任务工作记忆', desc: `${state.tasks.length} 次研究过程与证据链` },
                  ].map((layer) => (
                    <div
                      key={layer.name}
                      className={`p-2.5 rounded-lg border ${
                        layer.highlight
                          ? 'bg-[var(--accent-soft)]/50 border-[var(--accent-border)]'
                          : 'bg-[var(--bg-subtle)]/60 border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="font-semibold mb-0.5">{layer.name}</div>
                      <div className="text-[var(--text-secondary)]">{layer.desc}</div>
                    </div>
                  ))}
                </div>

                {/* Pending Opt-in Habit Suggestions */}
                {state.pendingHabitSuggestions.length > 0 && (
                  <div className="mt-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/45 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--accent)]">
                      待你确认的长期习惯建议（{state.pendingHabitSuggestions.length} 条 · 尚未自动绑定）
                    </div>
                    {state.pendingHabitSuggestions.map((sug) => (
                      <div
                        key={sug.id}
                        className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold">{sug.title}</div>
                          <div className="text-xs text-[var(--text-secondary)]">{sug.detail}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">来源：{sug.sourceLabel}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => acceptHabitSuggestion(sug.id)}
                            className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
                          >
                            记为长期习惯
                          </button>
                          <button
                            type="button"
                            onClick={() => dismissHabitSuggestion(sug.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            忽略
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Editable Memory Cards */}
              <div className="space-y-2.5">
                {state.memories.map((m) => {
                  const isEditing = editingMemId === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-4 bg-[var(--bg-surface)] space-y-2 transition ${
                        m.enabled
                          ? 'border-[var(--border-subtle)]'
                          : 'border-dashed border-[var(--border-subtle)] opacity-60'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            value={editMemTitle}
                            onChange={(e) => setEditMemTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                          />
                          <textarea
                            rows={2}
                            value={editMemDetail}
                            onChange={(e) => setEditMemDetail(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMemId(null)}
                              className="px-2.5 py-1 rounded text-xs text-[var(--text-secondary)] cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateMemory(m.id, editMemTitle, editMemDetail);
                                setEditingMemId(null);
                              }}
                              className="px-3 py-1 rounded-md text-xs font-medium bg-[var(--accent)] text-white flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              保存修改
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-1.5 py-0.2 rounded text-[10.5px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                                  {m.category === 'preference'
                                    ? '表达/格式偏好'
                                    : m.category === 'focus'
                                    ? '当前研究重点'
                                    : '学习习惯'}
                                </span>
                                {m.isNew && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                                    刚刚反哺新增
                                  </span>
                                )}
                                <span className="text-xs font-semibold">{m.title}</span>
                              </div>
                              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                {m.detail}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleMemory(m.id)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                                  m.enabled
                                    ? 'bg-[var(--fact-bg)] text-[var(--fact-text)] border-[var(--fact-border)]'
                                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                                }`}
                              >
                                {m.enabled ? '生效中' : '已停用'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMemId(m.id);
                                  setEditMemTitle(m.title);
                                  setEditMemDetail(m.detail);
                                }}
                                className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteMemory(m.id)}
                                className="p-1.5 rounded hover:bg-[var(--danger-bg)] text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                            <span>
                              来源依据：{m.sourceLabel}（{m.createdAt}）
                            </span>
                            {m.sourceType === 'note' && m.sourceRefId && (
                              <button
                                type="button"
                                onClick={() => navigate({ view: 'notes', entityId: m.sourceRefId })}
                                className="text-[var(--accent)] hover:underline cursor-pointer"
                              >
                                查看来源笔记 →
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Manual add memory */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newMemTitle.trim()) return;
                  addMemory({
                    category: 'preference',
                    title: newMemTitle.trim(),
                    detail: newMemDetail.trim() || '由用户手动添加的长期偏好',
                    sourceLabel: '用户手动设定',
                    sourceType: 'conversation',
                    enabled: true,
                  });
                  setNewMemTitle('');
                  setNewMemDetail('');
                }}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2.5"
              >
                <div className="text-xs font-semibold">手动补充一条长期偏好或研究背景</div>
                <input
                  value={newMemTitle}
                  onChange={(e) => setNewMemTitle(e.target.value)}
                  placeholder="例如：解释英文医学缩写时附带中文全称"
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <div className="flex gap-2">
                  <input
                    value={newMemDetail}
                    onChange={(e) => setNewMemDetail(e.target.value)}
                    placeholder="详细说明（可选）"
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white cursor-pointer"
                  >
                    添加记忆
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. GITHUB -> OBSIDIAN ONE-WAY EXPORT (5.12) */}
          {tab === 'export' && (
            <div className="space-y-4">
              {/* Direction & Connection Header */}
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold flex items-center gap-1.5">
                      <Github className="w-4 h-4" />
                      GitHub → 本地 Obsidian 单向导出
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-medium">
                        Knowvia 正式成果
                      </span>
                      <ArrowRight className="w-3 h-3" />
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-medium">
                        GitHub 私人仓库
                      </span>
                      <ArrowRight className="w-3 h-3" />
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-medium">
                        用户本地 Obsidian（Git 拉取）
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateExportSettings({
                        githubConnected: !state.exportConfig.githubConnected,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
                      state.exportConfig.githubConnected
                        ? 'bg-[var(--fact-bg)] text-[var(--fact-text)] border-[var(--fact-border)]'
                        : 'bg-[var(--infer-bg)] text-[var(--infer-text)] border-[var(--infer-border)]'
                    }`}
                  >
                    {state.exportConfig.githubConnected
                      ? '已模拟连接 GitHub（点击断开测试）'
                      : '未连接 GitHub（点击连接）'}
                  </button>
                </div>

                {!state.exportConfig.githubConnected && (
                  <div className="rounded-lg bg-[var(--infer-bg)] border border-[var(--infer-border)] px-3 py-2 text-xs text-[var(--infer-text)]">
                    当前未连接 GitHub 仓库：你可以正常预览导出路径与文件差异，但无法执行推送（绝不会显示“导出成功”）。
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                      目标仓库
                    </label>
                    <input
                      value={state.exportConfig.repoFullName}
                      onChange={(e) => updateExportSettings({ repoFullName: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] font-mono-code text-[11.5px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                      导出根目录
                    </label>
                    <input
                      value={state.exportConfig.rootDir}
                      onChange={(e) => updateExportSettings({ rootDir: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] font-mono-code text-[11.5px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                      默认目录映射规则
                    </label>
                    <select
                      value={state.exportConfig.pathMode}
                      onChange={(e) => updateExportSettings({ pathMode: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs"
                    >
                      <option value="by_topic">按专题文件夹结构自动映射</option>
                      <option value="flat">全部平铺到根目录</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Selectable Items & Remote Conflict Detection */}
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold">
                      选择本次导出内容（已选 {selectedExportItems.length} 项 · 临时草稿默认不勾选）
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      runExportPreview();
                      setPreviewOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                  >
                    预览导出路径与差异（推送前必经步骤）
                  </button>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {state.exportConfig.items.map((item) => {
                    const effectivePath =
                      item.customPath ||
                      (state.exportConfig.pathMode === 'flat'
                        ? `${state.exportConfig.rootDir}/${item.title}.md`
                        : `${state.exportConfig.rootDir}/${item.topicPath}/${item.title}.md`);
                    return (
                      <div key={item.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={() => toggleExportItem(item.id)}
                              className="mt-0.5 accent-[var(--accent)]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium">{item.title}</span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.2 rounded ${
                                    item.isDraft
                                      ? 'bg-[var(--infer-bg)] text-[var(--infer-text)]'
                                      : 'bg-[var(--fact-bg)] text-[var(--fact-text)]'
                                  }`}
                                >
                                  {item.isDraft ? '临时草稿（需主动勾选）' : '正式产物'}
                                </span>
                                {item.hasRemoteConflict && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.2 rounded bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)]">
                                    <AlertTriangle className="w-3 h-3" />
                                    {item.conflictResolution === 'pending'
                                      ? '检测到远端文件外部修改冲突'
                                      : `已设定冲突处理：${item.conflictResolution}`}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-2">
                                <span className="text-[11px] font-mono-code text-[var(--text-muted)] truncate">
                                  目标路径：{effectivePath}
                                </span>
                              </div>
                            </div>
                          </label>

                          {item.hasRemoteConflict && (
                            <button
                              type="button"
                              onClick={() =>
                                setInspectConflictId(
                                  inspectConflictId === item.id ? null : item.id
                                )
                              }
                              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)] shrink-0 cursor-pointer"
                            >
                              {inspectConflictId === item.id ? '收起冲突对比' : '查看远端冲突 Diff'}
                            </button>
                          )}
                        </div>

                        {/* Optional custom path override */}
                        <div className="pl-6">
                          <input
                            value={item.customPath || ''}
                            onChange={(e) => updateExportItemPath(item.id, e.target.value)}
                            placeholder="可选：覆盖此文件的自定义仓库路径（留空则沿用全局规则）"
                            className="w-full max-w-md px-2 py-1 text-[11px] font-mono-code rounded bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                          />
                        </div>

                        {/* Remote Conflict Diff & Resolution */}
                        {item.hasRemoteConflict && inspectConflictId === item.id && item.remoteContent && (
                          <div className="ml-6 mt-2 p-3.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)]/25 space-y-3">
                            <div className="text-xs text-[var(--danger-text)] font-medium">
                              GitHub 远端文件已被外部修改（例如你在本地 Obsidian 里新增了查房记录）。Knowvia 绝不静默覆盖远端，请选择处理方式：
                            </div>
                            <DiffViewer
                              originalText={item.remoteContent}
                              modifiedText={item.localContent}
                              originalLabel="GitHub 远端当前版本"
                              modifiedLabel="Knowvia 本次待导出版本"
                              mode="split"
                            />
                            <div className="flex flex-wrap gap-2">
                              {[
                                { id: 'keep_remote', label: '保留远端修改（本次跳过该文件）' },
                                { id: 'save_as_new', label: '另存为新文件名（双方都保留）' },
                                { id: 'overwrite_remote', label: '明确确认覆盖远端文件' },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => resolveExportConflict(item.id, opt.id as any)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${
                                    item.conflictResolution === opt.id
                                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-medium'
                                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mandatory Pre-Push Preview Panel */}
              {previewOpen && (
                <div className="rounded-xl border-2 border-[var(--accent-border)] bg-[var(--bg-surface)] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">提交前最终预览</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--infer-bg)] text-[var(--infer-text)]">
                      原型演示模式：仅预览，不发起真实 GitHub 写入
                    </span>
                  </div>

                  {unresolvedExportConflicts.length > 0 && (
                    <div className="rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-border)] p-3 text-xs text-[var(--danger-text)]">
                      尚有 {unresolvedExportConflicts.length} 个文件存在未处理的远端冲突，请先展开上方「查看远端冲突 Diff」选择处理方式。
                    </div>
                  )}

                  <div className="rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] p-3 font-mono-code text-[11.5px] space-y-1">
                    {selectedExportItems.map((i) => (
                      <div key={i.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {i.conflictResolution === 'keep_remote'
                            ? '[SKIP] '
                            : i.conflictResolution === 'save_as_new'
                            ? '[NEW]  '
                            : '[SYNC] '}
                          {i.customPath || i.targetPath}
                        </span>
                        <span className="text-[var(--text-muted)] shrink-0">
                          {i.localContent.length} 字符
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      同一项再次导出会更新同一路径（版本由 Git commit 历史记录）。
                    </span>
                    <button
                      type="button"
                      disabled={
                        !state.exportConfig.githubConnected ||
                        unresolvedExportConflicts.length > 0 ||
                        selectedExportItems.length === 0
                      }
                      onClick={() =>
                        pushToast({
                          kind: 'info',
                          title: '演示预览确认完成（未向真实 GitHub 推送）',
                          description: `在正式后端接入后，本次将向 ${state.exportConfig.repoFullName} 提交 ${selectedExportItems.length} 份 Markdown 变更。`,
                        })
                      }
                      className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] disabled:opacity-40 text-white cursor-pointer"
                    >
                      {!state.exportConfig.githubConnected
                        ? '未连接 GitHub（无法推送）'
                        : unresolvedExportConflicts.length > 0
                        ? '请先处理远端冲突'
                        : '模拟确认导出（演示提示）'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. QUICK PROMPTS & TEMPLATES */}
          {tab === 'prompts' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">快捷指令库（可在阅读器 / 编辑器 / Agent 一键调用）</h2>
                <div className="space-y-2">
                  {state.quickPrompts.map((qp) => (
                    <div
                      key={qp.id}
                      className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs"
                    >
                      <div className="font-semibold">{qp.name}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {qp.promptTemplate}
                      </div>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newQpName.trim() || !newQpPrompt.trim()) return;
                    addCustomQuickPrompt({
                      name: newQpName.trim(),
                      description: '自定义快捷指令',
                      promptTemplate: newQpPrompt.trim(),
                      scopeHint: 'all',
                    });
                    setNewQpName('');
                    setNewQpPrompt('');
                  }}
                  className="pt-2 border-t border-[var(--border-subtle)] space-y-2"
                >
                  <input
                    value={newQpName}
                    onChange={(e) => setNewQpName(e.target.value)}
                    placeholder="新快捷指令名称，例如：提炼高频考题"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <div className="flex gap-2">
                    <input
                      value={newQpPrompt}
                      onChange={(e) => setNewQpPrompt(e.target.value)}
                      placeholder="指令内容（调用时自动带入当前资料/选段/专题上下文）"
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white cursor-pointer"
                    >
                      保存指令
                    </button>
                  </div>
                </form>
              </div>

              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">自定义 Markdown 笔记模板</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newTplName.trim() || !newTplContent.trim()) return;
                    addCustomTemplate({
                      name: newTplName.trim(),
                      category: '自定义模板',
                      description: '用户新建的 Markdown 结构模板',
                      content: newTplContent.trim(),
                    });
                    setNewTplName('');
                    setNewTplContent('');
                  }}
                  className="space-y-2"
                >
                  <input
                    value={newTplName}
                    onChange={(e) => setNewTplName(e.target.value)}
                    placeholder="模板名称，例如：临床病例查房汇报模板"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <textarea
                    rows={3}
                    value={newTplContent}
                    onChange={(e) => setNewTplContent(e.target.value)}
                    placeholder="# 模板标题&#10;## 1. 关键信息&#10;- "
                    className="w-full px-3 py-2 text-xs font-mono-code rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white cursor-pointer"
                  >
                    添加到模板库
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* 6. DATA & TRASH RECOVERY */}
          {tab === 'data' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">已删除资料回收站（恢复后自动还原笔记引用关联）</h2>
                {deletedSources.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    回收站为空。删除资料绝不会连带删除你的笔记；你可以在「全部资料」删除一条被笔记引用的文献来验证该保护机制。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {deletedSources.map((s) => (
                      <div
                        key={s.id}
                        className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{s.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            删除于 {s.deletedAt}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => restoreSource(s.id)}
                          className="px-3 py-1 rounded-md text-xs font-medium bg-[var(--fact-bg)] text-[var(--fact-text)] border border-[var(--fact-border)] flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          恢复资料
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold">重置原型演示数据</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    清空本地存储修改，恢复到初始 6 条完整故事线预设状态。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)] shrink-0 cursor-pointer"
                >
                  重置全部演示数据
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
