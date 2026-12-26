import React, { useState, useMemo } from 'react';
import {
  Home,
  Inbox,
  Library,
  FileText,
  Bot,
  Search,
  Settings,
  Plus,
  Bell,
  Sun,
  Moon,
  Sparkles,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Check,
  Brain,
  FlaskConical,
  MessageSquare,
  FolderKanban,
} from 'lucide-react';
import { useKnowvia } from '../services/knowviaStore';
import { TopicFolder } from '../domain/types';
import { getTopicBreadcrumb } from '../utils/helpers';
import { TopicIconBadge, TOPIC_ICON_OPTIONS } from './ui/VisualIcons';

interface AppShellProps {
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children, rightPanel }) => {
  const {
    state,
    route,
    navigate,
    inboxSources,
    unreadNotificationCount,
    agentDrawerOpen,
    setAgentDrawerOpen,
    openContextAgent,
    openImportModal,
    setCommandPaletteOpen,
    setDemoDrawerOpen,
    toggleTheme,
    markNotificationRead,
    markAllNotificationsRead,
    createTopic,
    toasts,
    dismissToast,
  } = useKnowvia();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(244);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({
    'topic-med': true,
    'topic-cardio': false,
  });
  const [topicFilterOpen, setTopicFilterOpen] = useState(false);
  const [topicFilterQuery, setTopicFilterQuery] = useState('');
  const [newTopicModal, setNewTopicModal] = useState<{ open: boolean; parentId: string | null }>({
    open: false,
    parentId: null,
  });
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [newTopicIcon, setNewTopicIcon] = useState('folder');

  const runningTaskCount = state.tasks.filter((t) => t.status === 'running').length;

  const toggleExpand = (id: string) => {
    setExpandedTopics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // When searching in sidebar, match any topic at any depth cleanly
  const matchedFilterTopics = useMemo(() => {
    const q = topicFilterQuery.trim().toLowerCase();
    if (!q) return null;
    return state.topics.filter((t) => t.name.toLowerCase().includes(q));
  }, [state.topics, topicFilterQuery]);

  const rootTopics = useMemo(
    () => state.topics.filter((t) => t.parentId === null),
    [state.topics]
  );

  // Cap directly displayed roots in sidebar to 7 so even 50+ topics never bloat sidebar
  const visibleRootTopics = rootTopics.slice(0, 7);
  const hasMoreRoots = rootTopics.length > 7;

  const handleOpenAgent = () => {
    if (route.view === 'reader' && route.entityId) {
      openContextAgent({ contextType: 'source', contextId: route.entityId });
      return;
    }
    if (route.view === 'topic' && route.entityId) {
      openContextAgent({ contextType: 'topic', contextId: route.entityId });
      return;
    }
    if (route.view === 'notes' || route.view === 'task_detail') {
      openContextAgent({ contextType: 'global' });
      return;
    }
    if (agentDrawerOpen) {
      setAgentDrawerOpen(false);
      return;
    }
    openContextAgent({ contextType: 'global' });
  };

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (mv: MouseEvent) => {
      const next = Math.min(340, Math.max(204, startW + (mv.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderBreadcrumb = () => {
    switch (route.view) {
      case 'home':
        return <span className="font-semibold text-[15px]">首页</span>;
      case 'chat':
        return <span className="font-semibold text-[15px]">AI 助手</span>;
      case 'inbox':
        return (
          <span className="flex items-center gap-2 font-semibold text-[15px]">
            <span>收件箱</span>
            {inboxSources.length > 0 && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                {inboxSources.length}
              </span>
            )}
          </span>
        );
      case 'sources':
        return <span className="font-semibold text-[15px]">资料库</span>;
      case 'topics':
        return <span className="font-semibold text-[15px]">全部专题</span>;
      case 'topic': {
        const path = route.entityId ? getTopicBreadcrumb(route.entityId, state.topics) : [];
        return (
          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <button
              type="button"
              onClick={() => navigate({ view: 'topics' })}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
            >
              专题
            </button>
            {path.map((tp, idx) => (
              <React.Fragment key={tp.id}>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() => navigate({ view: 'topic', entityId: tp.id })}
                  className={`truncate cursor-pointer hover:underline ${
                    idx === path.length - 1
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {tp.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        );
      }
      case 'reader': {
        const src = state.sources.find((s) => s.id === route.entityId);
        return (
          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            <button
              type="button"
              onClick={() =>
                src?.organizeStatus === 'inbox'
                  ? navigate({ view: 'inbox' })
                  : navigate({ view: 'sources' })
              }
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
            >
              {src?.organizeStatus === 'inbox' ? '收件箱' : '资料库'}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span className="font-medium truncate">{src?.title || '阅读器'}</span>
          </div>
        );
      }
      case 'notes':
        return <span className="font-semibold text-[15px]">笔记库</span>;
      case 'tasks':
        return <span className="font-semibold text-[15px]">研究任务</span>;
      case 'task_detail': {
        const task = state.tasks.find((t) => t.id === route.entityId);
        return (
          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            <button
              type="button"
              onClick={() => navigate({ view: 'tasks' })}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
            >
              研究任务
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span className="font-medium truncate">{task?.title || '任务详情'}</span>
          </div>
        );
      }
      case 'search':
        return <span className="font-semibold text-[15px]">搜索</span>;
      case 'settings':
        return <span className="font-semibold text-[15px]">设置</span>;
    }
  };

  // True collapsible nested folder tree (Notion / Obsidian / Finder logic!)
  const renderTopicTreeNodes = (nodes: TopicFolder[], depth = 0): React.ReactNode => {
    return nodes.map((topic) => {
      const children = state.topics.filter((t) => t.parentId === topic.id);
      const isExpanded = Boolean(expandedTopics[topic.id]);
      const isActive = route.view === 'topic' && route.entityId === topic.id;

      return (
        <div key={topic.id}>
          <div
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex items-center gap-1 pr-2 py-1.5 rounded-xl text-[13.5px] transition cursor-pointer ${
              isActive
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (children.length > 0) toggleExpand(topic.id);
              }}
              aria-label={isExpanded ? '折叠子专题' : '展开子专题'}
              className={`w-4 h-4 flex items-center justify-center rounded hover:bg-[var(--bg-subtle)] shrink-0 cursor-pointer ${
                children.length === 0 ? 'opacity-0 pointer-events-none' : 'text-[var(--text-muted)]'
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                navigate({ view: 'topic', entityId: topic.id });
                setMobileMenuOpen(false);
              }}
              className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
            >
              <TopicIconBadge icon={topic.icon} accent={topic.accent} size="xs" />
              <span className="truncate">{topic.name}</span>
            </button>

            <button
              type="button"
              title="新建子专题"
              onClick={(e) => {
                e.stopPropagation();
                setNewTopicModal({ open: true, parentId: topic.id });
              }}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {children.length > 0 && isExpanded && (
            <div className="relative">
              <div
                style={{ left: `${15 + depth * 14}px` }}
                className="absolute top-0 bottom-1 w-px bg-[var(--border-subtle)]"
              />
              {renderTopicTreeNodes(children, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const primaryNav = [
    {
      id: 'home',
      label: '首页',
      icon: <Home className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'home',
      onClick: () => navigate({ view: 'home' }),
    },
    {
      id: 'chat',
      label: 'AI 助手',
      icon: <MessageSquare className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'chat',
      onClick: () => {
        setAgentDrawerOpen(false);
        navigate({ view: 'chat' });
      },
    },
    {
      id: 'inbox',
      label: '收件箱',
      icon: <Inbox className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'inbox',
      badge: inboxSources.length > 0 ? inboxSources.length : undefined,
      dot: inboxSources.length > 0,
      onClick: () => navigate({ view: 'inbox' }),
    },
    {
      id: 'sources',
      label: '资料库',
      icon: <Library className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'sources' || route.view === 'reader',
      onClick: () => navigate({ view: 'sources' }),
    },
    {
      id: 'notes',
      label: '笔记库',
      icon: <FileText className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'notes',
      onClick: () => navigate({ view: 'notes' }),
    },
    {
      id: 'tasks',
      label: '研究任务',
      icon: <Bot className="w-[17px] h-[17px] shrink-0" />,
      active: route.view === 'tasks' || route.view === 'task_detail',
      badge: runningTaskCount > 0 ? `${runningTaskCount} 进行中` : undefined,
      badgeAccent: runningTaskCount > 0,
      dot: runningTaskCount > 0,
      onClick: () => navigate({ view: 'tasks' }),
    },
  ];

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none overflow-hidden">
      {/* Brand Header — ZERO overlap when collapsed! */}
      <div
        className={`h-14 flex items-center shrink-0 ${
          sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3.5'
        }`}
      >
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          title="Knowvia 首页"
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-xs font-bold shadow-xs shrink-0">
            K
          </div>
          {!sidebarCollapsed && (
            <span className="font-semibold text-[15px] tracking-tight truncate">Knowvia</span>
          )}
        </button>

        {/* Only show collapse button inside sidebar when EXPANDED; when collapsed, expand toggle sits cleanly in Topbar! */}
        {!sidebarCollapsed && (
          <button
            type="button"
            title="收起侧栏"
            onClick={() => setSidebarCollapsed(true)}
            className="hidden lg:flex p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Search & Quick Import */}
      {!sidebarCollapsed ? (
        <div className="px-3 pb-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs text-[var(--text-muted)] flex items-center justify-between shadow-[var(--shadow-sm)] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5" />
                搜索…
              </span>
              <kbd className="text-[11px] px-1.5 py-0.2 rounded bg-[var(--bg-subtle)]">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={() => openImportModal(route.view === 'topic' ? route.entityId : null)}
              title="导入资料"
              className="btn-ink p-2 rounded-xl shadow-[var(--shadow-sm)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="px-2 pb-3 space-y-2 flex flex-col items-center">
          <button
            type="button"
            title="导入资料"
            onClick={() => openImportModal(route.view === 'topic' ? route.entityId : null)}
            className="btn-ink w-9 h-9 rounded-xl flex items-center justify-center shadow-[var(--shadow-sm)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="搜索 (⌘K)"
            onClick={() => setCommandPaletteOpen(true)}
            className="w-9 h-9 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Nav + True Nested Topics Tree */}
      <div className="flex-1 overflow-y-auto px-2.5 space-y-5">
        <nav className={`space-y-1 ${sidebarCollapsed ? 'flex flex-col items-center' : ''}`}>
          {primaryNav.map((item) => (
            <button
              key={item.id}
              type="button"
              title={sidebarCollapsed ? item.label : undefined}
              onClick={() => {
                item.onClick();
                setMobileMenuOpen(false);
              }}
              className={`relative flex items-center transition cursor-pointer ${
                sidebarCollapsed
                  ? 'w-9 h-9 justify-center rounded-xl'
                  : 'w-full justify-between px-3 py-2 rounded-xl text-[14px]'
              } ${
                item.active
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={item.active ? 'text-[var(--accent)]' : ''}>{item.icon}</span>
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </span>

              {!sidebarCollapsed && item.badge !== undefined && (
                <span
                  className={`text-xs px-2 py-0.2 rounded-full font-medium ${
                    item.badgeAccent
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] animate-soft-pulse'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.badge}
                </span>
              )}

              {/* Subtle status dot on collapsed icon rail */}
              {sidebarCollapsed && item.dot && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
          ))}
        </nav>

        {/* Nested Topics Section (Clean Tree, Scales Gracefully to 50+ Topics) */}
        {!sidebarCollapsed ? (
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="px-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigate({ view: 'topics' })}
                className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                专题
              </button>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  title="查找专题"
                  onClick={() => {
                    setTopicFilterOpen((o) => !o);
                    if (topicFilterOpen) setTopicFilterQuery('');
                  }}
                  className={`p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                    topicFilterOpen ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="新建专题"
                  onClick={() => setNewTopicModal({ open: true, parentId: null })}
                  className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {topicFilterOpen && (
              <div className="px-1.5 pb-1">
                <input
                  autoFocus
                  value={topicFilterQuery}
                  onChange={(e) => setTopicFilterQuery(e.target.value)}
                  placeholder="快速定位专题…"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            <div className="space-y-0.5">
              {matchedFilterTopics ? (
                matchedFilterTopics.length > 0 ? (
                  matchedFilterTopics.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        navigate({ view: 'topic', entityId: t.id });
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-[13.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <TopicIconBadge icon={t.icon} accent={t.accent} size="xs" />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2 text-xs text-[var(--text-muted)]">未找到匹配专题</div>
                )
              ) : (
                renderTopicTreeNodes(visibleRootTopics, 0)
              )}

              <button
                type="button"
                onClick={() => {
                  navigate({ view: 'topics' });
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs transition cursor-pointer mt-1.5 ${
                  route.view === 'topics'
                    ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FolderKanban className="w-3.5 h-3.5" />
                  {hasMoreRoots ? `全部专题 (${state.topics.length})` : '管理全部专题'}
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          </div>
        ) : (
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col items-center">
            <button
              type="button"
              title={`全部专题 (${state.topics.length})`}
              onClick={() => navigate({ view: 'topics' })}
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                route.view === 'topics' || route.view === 'topic'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <FolderKanban className="w-[17px] h-[17px]" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Clean Dock */}
      <div className="p-2.5 border-t border-[var(--border-subtle)] shrink-0 flex justify-center">
        <button
          type="button"
          title={sidebarCollapsed ? '设置与偏好' : undefined}
          onClick={() => {
            navigate({ view: 'settings', settingsTab: 'account' });
            setMobileMenuOpen(false);
          }}
          className={`flex items-center transition cursor-pointer ${
            sidebarCollapsed
              ? 'w-9 h-9 justify-center rounded-xl'
              : 'w-full justify-between px-2.5 py-2 rounded-xl'
          } ${
            route.view === 'settings'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] border border-[var(--border-subtle)]'
              : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-transparent'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center text-xs font-semibold shrink-0">
              {state.user.name.slice(0, 1)}
            </span>
            {!sidebarCollapsed && (
              <span className="min-w-0 text-left">
                <span className="block text-sm font-medium text-[var(--text-primary)] truncate">
                  {state.user.name}
                </span>
                <span className="block text-[11px] text-[var(--text-muted)] truncate">
                  设置 · 记忆 · 导出
                </span>
              </span>
            )}
          </span>
          {!sidebarCollapsed && <Settings className="w-4 h-4 text-[var(--text-muted)] shrink-0" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar (collapsible & resizable!) */}
      <aside
        style={{ width: sidebarCollapsed ? '60px' : `${sidebarWidth}px` }}
        className="hidden lg:block shrink-0 relative transition-[width] duration-150"
      >
        {sidebarContent}
        {!sidebarCollapsed && (
          <div
            onMouseDown={startSidebarResize}
            title="拖拽调整左侧栏宽度"
            className="absolute right-0 top-0 bottom-0 w-1.5 -mr-0.5 cursor-col-resize hover:bg-[var(--accent)]/30 transition z-20"
          />
        )}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-black/35 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-[268px] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Clean Topbar — Expand Sidebar toggle lives cleanly here when collapsed! */}
        <header className="h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-xs flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
              title="打开导航"
            >
              <Menu className="w-4 h-4" />
            </button>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="hidden lg:flex p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                title="展开侧边栏"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="min-w-0 truncate">{renderBreadcrumb()}</div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDemoDrawerOpen(true)}
              className="px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
              title="原型验收助手"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="hidden sm:inline">验收助手</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={state.settings.theme === 'light' ? '暗色模式' : '浅色模式'}
              className="p-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              {state.settings.theme === 'light' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                title="通知"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--danger-text)]" />
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-[360px] sm:w-[400px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-lg)] z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                      <span className="text-sm font-semibold">通知</span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        全部已读
                      </button>
                    </div>
                    <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      {state.notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            setNotifOpen(false);
                            navigate({
                              view: n.targetRoute.view,
                              entityId: n.targetRoute.entityId,
                              settingsTab: n.targetRoute.subTab as any,
                            });
                          }}
                          className={`w-full text-left px-4 py-3.5 hover:bg-[var(--bg-hover)] transition cursor-pointer ${
                            !n.read ? 'bg-[var(--accent-soft)]/35' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-medium flex items-center gap-1.5">
                              {!n.read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                              )}
                              {n.title}
                            </span>
                            <span className="text-xs text-[var(--text-muted)] shrink-0">
                              {n.createdAt}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {n.body}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {route.view !== 'chat' && (
              <button
                type="button"
                onClick={handleOpenAgent}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[13px] font-medium flex items-center gap-1.5 transition border cursor-pointer ${
                  agentDrawerOpen
                    ? 'btn-ink border-transparent'
                    : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">AI 助手</span>
              </button>
            )}
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <main className="flex-1 min-w-0 h-full overflow-y-auto">{children}</main>
          {route.view !== 'chat' && rightPanel}
        </div>
      </div>

      {/* Create Topic Modal */}
      {newTopicModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setNewTopicModal({ open: false, parentId: null })}
        >
          <div
            className="w-full max-w-[440px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-[var(--shadow-lg)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">
              {newTopicModal.parentId
                ? `在「${state.topics.find((t) => t.id === newTopicModal.parentId)?.name}」下新建子专题`
                : '新建专题'}
            </h3>
            <div className="space-y-3">
              <input
                autoFocus
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="专题名称，例如：心律失常 / 竞品调研"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                value={newTopicDesc}
                onChange={(e) => setNewTopicDesc(e.target.value)}
                placeholder="简短描述（可选）"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div>
                <div className="text-xs text-[var(--text-muted)] mb-2">选择图标</div>
                <div className="flex flex-wrap gap-2">
                  {TOPIC_ICON_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      onClick={() => setNewTopicIcon(opt.id)}
                      className={`p-1.5 rounded-xl border transition cursor-pointer ${
                        newTopicIcon === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <TopicIconBadge icon={opt.id} accent="#3854B0" size="sm" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewTopicModal({ open: false, parentId: null })}
                className="px-3.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newTopicName.trim()) return;
                  const id = createTopic(
                    newTopicName,
                    newTopicModal.parentId,
                    newTopicDesc,
                    newTopicIcon
                  );
                  if (newTopicModal.parentId) {
                    setExpandedTopics((prev) => ({ ...prev, [newTopicModal.parentId!]: true }));
                  }
                  setNewTopicName('');
                  setNewTopicDesc('');
                  setNewTopicIcon('folder');
                  setNewTopicModal({ open: false, parentId: null });
                  navigate({ view: 'topic', entityId: id });
                }}
                className="btn-ink px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
              >
                创建专题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-[400px] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl border p-4 shadow-[var(--shadow-md)] bg-[var(--bg-surface)] flex flex-col gap-2 ${
              t.kind === 'memory'
                ? 'border-[var(--accent-border)]'
                : t.kind === 'warning'
                ? 'border-[var(--infer-border)]'
                : 'border-[var(--border-subtle)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {t.kind === 'memory' && <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                <span>{t.title}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {t.description && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t.description}
              </p>
            )}
            {(t.actionLabel || t.secondaryLabel) && (
              <div className="flex items-center gap-2 pt-0.5">
                {t.actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onAction?.();
                      dismissToast(t.id);
                    }}
                    className="px-3 py-1 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 cursor-pointer"
                  >
                    {t.actionLabel}
                  </button>
                )}
                {t.secondaryLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onSecondary?.();
                      dismissToast(t.id);
                    }}
                    className="px-3 py-1 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {t.secondaryLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
