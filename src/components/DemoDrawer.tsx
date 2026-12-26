import React from 'react';
import {
  X,
  Compass,
  ArrowRight,
  AlertTriangle,
  FastForward,
  LogOut,
  RotateCcw,
  Cpu,
  FlaskConical,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';

export const DemoDrawer: React.FC = () => {
  const {
    state,
    route,
    demoDrawerOpen,
    setDemoDrawerOpen,
    navigate,
    triggerSimulatedNoteConflict,
    triggerTaskModelNotice,
    advanceRunningTaskStep,
    logoutToAuthPage,
    resetDemoData,
  } = useKnowvia();

  if (!demoDrawerOpen) return null;

  const runningTask = state.tasks.find((t) => t.status === 'running');
  const activeTaskId =
    route.view === 'task_detail' && route.entityId ? route.entityId : 'task-hf-review';
  const activeNoteId =
    route.view === 'notes' && route.entityId ? route.entityId : 'note-hf-basics';

  const storylines = [
    {
      id: 'S1',
      title: '医学生文献综述与长任务研究',
      desc: '审阅对比报告、三类溯源过滤、原文页码核验，或测试运行中追加指令。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'task_detail', entityId: 'task-hf-review' });
      },
    },
    {
      id: 'S2',
      title: '多模态导入、去重与收件箱整理',
      desc: '批量导入测试包、重复链接复用、付费墙补正文、筛选选区保护。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'inbox' });
      },
    },
    {
      id: 'S3',
      title: 'PDF / 视频防漂移摘录与选段提问',
      desc: '划词打开摘录卡后翻页或拖动视频进度，验证锚点始终锁定原位置。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'reader', entityId: 'src-pdf-esc2026' });
      },
    },
    {
      id: 'S4',
      title: '笔记 AI Diff、版本还原与并发冲突',
      desc: '单栏/分栏切换、AI 修改先看 Diff、还原不抹历史、并发冲突双版本保留。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'notes', entityId: 'note-hf-basics' });
      },
    },
    {
      id: 'S5',
      title: '记忆反哺闭环与透明管控',
      desc: '停用或编辑个人习惯记忆，在对话中直观看到参考依据与输出风格变化。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'settings', settingsTab: 'memory' });
      },
    },
    {
      id: 'S6',
      title: 'GitHub → Obsidian 导出与模型配置',
      desc: '预览路径与远端冲突 Diff、体验免 Key 开箱即用与 BYOK 密钥掩码。',
      onClick: () => {
        setDemoDrawerOpen(false);
        navigate({ view: 'settings', settingsTab: 'export' });
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px] flex justify-end"
      onClick={() => setDemoDrawerOpen(false)}
    >
      <div
        className="w-full max-w-[400px] h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] shadow-[var(--shadow-lg)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h3 className="text-sm font-semibold">原型验收助手</h3>
              <p className="text-xs text-[var(--text-muted)]">
                所有测试与模拟触发器统一收在这里，不干扰主界面
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDemoDrawerOpen(false)}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 6 Storylines */}
          <section className="space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[var(--accent)]" />
              6 条核心故事线直达
            </div>
            <div className="space-y-2">
              {storylines.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={s.onClick}
                  className="w-full text-left p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] transition group cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-[var(--accent)]">
                      {s.id} · {s.title}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0" />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{s.desc}</p>
                </button>
              ))}
            </div>
          </section>

          {/* Edge-case simulators */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-semibold text-[var(--text-muted)]">
              边界状态一键触发（验收专用）
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  triggerSimulatedNoteConflict(activeNoteId);
                  setDemoDrawerOpen(false);
                  navigate({ view: 'notes', entityId: activeNoteId });
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--bg-app)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4 text-[var(--infer-text)] shrink-0" />
                <div>
                  <div>触发笔记「并发编辑冲突」保护</div>
                  <div className="text-[12px] font-normal text-[var(--text-muted)]">
                    模拟另一标签页保存了新版，点保存即验证双版本保留
                  </div>
                </div>
              </button>

              {runningTask && (
                <button
                  type="button"
                  onClick={() => {
                    advanceRunningTaskStep(runningTask.id);
                    setDemoDrawerOpen(false);
                    navigate({ view: 'task_detail', entityId: runningTask.id });
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--bg-app)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-2.5 cursor-pointer"
                >
                  <FastForward className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div>
                    <div>推进运行中研究任务的下一步</div>
                    <div className="text-[12px] font-normal text-[var(--text-muted)]">
                      触发安全节点，将「已收到」指令变为「已应用」
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  triggerTaskModelNotice(activeTaskId);
                  setDemoDrawerOpen(false);
                  navigate({ view: 'task_detail', entityId: activeTaskId });
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--bg-app)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <Cpu className="w-4 h-4 text-[var(--synth-text)] shrink-0" />
                <div>
                  <div>触发任务「模型切换知情告知」</div>
                  <div className="text-[12px] font-normal text-[var(--text-muted)]">
                    验证切换备选模型时向用户明确提示、绝不静默降级
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Session & Reset */}
          <section className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                setDemoDrawerOpen(false);
                logoutToAuthPage();
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-xs font-medium flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[var(--text-muted)]" />
              体验邮箱登录 / 注册引导页
            </button>
            <button
              type="button"
              onClick={() => {
                setDemoDrawerOpen(false);
                resetDemoData();
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)]/40 hover:bg-[var(--danger-bg)] text-xs font-medium text-[var(--danger-text)] flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              一键重置全部初始演示数据
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
