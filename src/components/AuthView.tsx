import React, { useState } from 'react';
import { BookOpen, Sparkles, ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';

export const AuthView: React.FC = () => {
  const { loginDemo, state } = useKnowvia();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(state.user.email);
  const [password, setPassword] = useState('••••••••••••');
  const [name, setName] = useState(state.user.name);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginDemo(email, name);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] flex flex-col lg:flex-row">
      {/* Left editorial value panel */}
      <div className="lg:w-[48%] bg-[var(--bg-sidebar)] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-10">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-sm">
              K
            </div>
            <span className="text-lg font-semibold tracking-tight">Knowvia</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              交互原型验收版
            </span>
          </div>

          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight leading-snug mb-4">
            把散落的信息沉淀成你的知识体系，
            <br />
            让 AI 越用越懂你。
          </h1>
          <p className="text-[var(--text-secondary)] text-sm leading-relaxed max-w-md mb-8">
            面向科研、医学、法学、职场研究与技术学习者的个人 AI 知识工作空间。收集、筛选、阅读批注、多步可溯源研究与单向 Obsidian 导出，全流程由你掌控。
          </p>

          <div className="space-y-4 max-w-md">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 w-7 h-7 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium">正向知识飞轮，而非用完即走的聊天框</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  你审阅保存的每一篇正式笔记与学习习惯，都会透明反哺后续研究上下文。
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 w-7 h-7 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--fact-text)] shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium">真实可溯源，明确区分三类陈述</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  来源事实、跨源综合与 AI 推理清晰标注，关键论断直达页码与时间戳原文。
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 w-7 h-7 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium">开箱即用，且知识所有权 100% 归你</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  注册登录即享平台默认模型，无需先填 API Key；AI 绝不静默覆盖你的正式笔记。
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
          私人工作空间数据严格隔离 · 本页面为交互原型认证流程演示，未向外部服务器发送账号信息。
        </div>
      </div>

      {/* Right auth card */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-14">
        <div className="w-full max-w-[400px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-7 shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition ${
                mode === 'login'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              邮箱登录
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition ${
                mode === 'register'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              注册私人空间
            </button>
          </div>

          <h2 className="text-lg font-semibold mb-1">
            {mode === 'login' ? '欢迎回到 Knowvia' : '创建你的个人知识工作空间'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mb-5">
            {mode === 'login'
              ? '输入邮箱进入私人空间，继续上次的文献阅读与研究任务。'
              : '注册后即开箱可用平台默认 AI 模型，也支持随时绑定自有 API Key。'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  你的称呼
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                  placeholder="例如：林知微"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                邮箱地址
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                密码
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{mode === 'login' ? '登录进入工作空间' : '完成注册并进入'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[11px] text-[var(--text-muted)]">原型验收快捷入口</span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <button
            type="button"
            onClick={() => loginDemo('lin.zhiwei@med-study.edu.cn', '林知微')}
            className="w-full py-2.5 px-3 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--fact-text)]" />
            一键以演示账号进入（含医学论文 / 行业 / 视频全量样本）
          </button>
        </div>
      </div>
    </div>
  );
};
