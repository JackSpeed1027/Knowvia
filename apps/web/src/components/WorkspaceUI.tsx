import { Component, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Clock3, Info } from "lucide-react";

/**
 * 页面级错误边界：单个子页面渲染异常时保留侧栏与顶栏导航，避免整站白屏。
 * 外层通过路由 key 重置本组件，切换路由后自动清除上一次的错误状态。
 */
export class WorkspaceErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <EmptyState title="这个页面暂时无法显示" description="当前页面遇到了未预期的数据或渲染错误，其他导航功能仍然可用。"
        action={<a className="button-like" href="#/home">返回工作台</a>} />;
    }
    return this.props.children;
  }
}

/** 正式工作空间共享的任务层级、状态和加载组件，避免各页面重复拼接相同样式。 */
export function PageHeader({ title, description, actions, eyebrow }: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return <header className="workspace-page-header">
    <div>
      {eyebrow && <span className="workspace-eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p className="workspace-page-description">{description}</p>}
    </div>
    {actions && <div className="workspace-page-actions">{actions}</div>}
  </header>;
}

const badgeIcons = {
  success: CheckCircle2,
  warning: Clock3,
  danger: AlertCircle,
  info: Info,
  neutral: Info,
};

export function StatusBadge({ tone = "neutral", children }: {
  tone?: keyof typeof badgeIcons;
  children: ReactNode;
}) {
  const Icon = badgeIcons[tone];
  return <span className={`status-badge status-${tone}`}><Icon size={13} aria-hidden />{children}</span>;
}

export function EmptyState({ title, description, action }: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return <div className="workspace-empty-state">
    <h2>{title}</h2>
    <p>{description}</p>
    {action && <div>{action}</div>}
  </div>;
}

export function LoadingBlock({ rows = 3, label = "正在加载内容" }: { rows?: number; label?: string }) {
  return <div className="workspace-loading" role="status">
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, index) => <span className="workspace-skeleton" key={index} aria-hidden />)}
  </div>;
}

export function InlineNotice({ tone = "info", children }: {
  tone?: "info" | "success" | "danger";
  children: ReactNode;
}) {
  return <div className={`workspace-notice notice-${tone}`} role={tone === "danger" ? "alert" : "status"}>{children}</div>;
}
