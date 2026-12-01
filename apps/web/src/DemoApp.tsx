import { ContextPanel, type PanelContext } from "./features/ContextPanel";
import { Notes } from "./features/NoteBrowser";
import { useState, useEffect } from "react";
import {
  BookOpen,
  House,
  Inbox,
  LibraryBig,
  NotebookPen,
  Sparkles,
  ListChecks,
  Search,
  Settings as Gear,
  Bell,
  Folder,
  PanelLeft,
  ChevronRight,
  Plus,
  Command,
  ChevronsUpDown,
  Layers3,
} from "lucide-react";
import { Home } from "./features/Home";
import { Library, Folders } from "./features/Library";
import { ResourceView } from "./features/Resource";
import { Editor } from "./features/Notes";
import { Agent, Tasks, TaskView } from "./features/Agent";
import {
  Auth,
  Alerts,
  Search as SearchPage,
  Settings,
} from "./features/Utility";
import { Import } from "./features/Import";
import { go } from "./components/shared";
import { useWorkspace, tick, isInInbox } from "./services/workspace";
const nav = [
  ["home", "工作台", House],
  ["inbox", "信息收件箱", Inbox],
  ["resources", "全部资料", LibraryBig],
  ["notes", "笔记中心", NotebookPen],
  ["agent", "Agent 工作空间", Sparkles],
  ["tasks", "任务中心", ListChecks],
  ["search", "全局搜索", Search],
] as const;
function currentHash() {
  return location.hash.replace(/^#\/?/, "") || "home";
}
function route() {
  return currentHash().replace(/^demo(?:\/|$)/, "") || "home";
}
export default function DemoApp() {
  const [path, R] = useState(route),
    [imp, I] = useState(false),
    [side, S] = useState(false),
    [menu, M] = useState(false),
    [panel, A] = useState(false),
    [context, setContext] = useState<PanelContext>({ selection: "" }),
    [toast, N] = useState(""),
    [openFolders, O] = useState<string[]>([]),
    s = useWorkspace();
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const change = () => {
        R(route());
        S(false);
        M(false);
        A(false);
        window.scrollTo(0, 0);
      },
      notice = (e: Event) => {
        N((e as CustomEvent).detail);
        clearTimeout(timeout);
        timeout = setTimeout(() => N(""), 3200);
      },
      keys = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "k") {
          e.preventDefault();
          go("search");
        }
        if (e.key === "Escape") {
          S(false);
          A(false);
          M(false);
        }
      };
    const openContext = (event: Event) => {
      setContext((event as CustomEvent<PanelContext>).detail);
      A(true);
    };
    window.addEventListener("knowvia-context", openContext);
    window.addEventListener("hashchange", change);
    window.addEventListener("notice", notice);
    window.addEventListener("keydown", keys);
    const timer = setInterval(tick, 18000);
    return () => {
      window.removeEventListener("knowvia-context", openContext);
      clearInterval(timer);
      clearTimeout(timeout);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("notice", notice);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  const [page, id = ""] = path.split("/");
  if (page === "auth" || sessionStorage.getItem("knowvia.session") === "out")
    return <Auth mode={id} key={id} />;
  const name =
    nav.find((n) => n[0] === page)?.[1] ||
    {
      folder: "专题工作空间",
      folders: "文件夹",
      resource: "资料详情",
      reader: "阅读器",
      note: "笔记编辑器",
      task: "任务详情",
      settings: "设置中心",
      notifications: "通知中心",
    }[page] ||
    "工作台";
  const pages: Record<string, React.ReactNode> = {
    home: <Home open={() => I(true)} />,
    inbox: <Library page={page} open={() => I(true)} />,
    resources: <Library page={page} open={() => I(true)} />,
    folders: <Folders />,
    folder: <Library page={page} id={id} open={() => I(true)} />,
    resource: <ResourceView id={id} reader={false} />,
    reader: <ResourceView id={id} reader />,
    notes: <Notes />,
    note: <Editor id={id} />,
    agent: <Agent scope={id} />,
    tasks: <Tasks />,
    task: <TaskView id={id} />,
    search: <SearchPage />,
    settings: <Settings />,
    notifications: <Alerts />,
  };
  function tree(parent: string): React.ReactNode {
    return s.folders
      .filter((f) => f.parent === parent)
      .map((f) => (
        <div key={f.id}>
          <div className="tree">
            <button
              aria-label={"展开 " + f.title}
              onClick={() =>
                O(
                  openFolders.includes(f.id)
                    ? openFolders.filter((x) => x !== f.id)
                    : [...openFolders, f.id],
                )
              }
            >
              <ChevronRight size={12} />
            </button>
            <button onClick={() => go("folder/" + f.id)}>
              <Folder size={15} />
              {f.title}
            </button>
          </div>
          {openFolders.includes(f.id) && (
            <div className="indent">{tree(f.id)}</div>
          )}
        </div>
      ));
  }
  return (
    <>
      {side && (
        <button
          className="shade"
          aria-label="关闭导航"
          onClick={() => S(false)}
        />
      )}
      <aside className={side ? "sidebar shown" : "sidebar"}>
        <div className="brand">
          <span>
            <BookOpen size={21} />
          </span>
          Knowvia
        </div>
        <button className="workspace" onClick={() => go("settings")}>
          <Layers3 size={18} />
          个人知识空间
          <ChevronsUpDown size={14} />
        </button>
        <small className="group">工作空间</small>
        {nav.map(([p, label, Icon]) => (
          <button
            className={"nav " + (page === p ? "chosen" : "")}
            onClick={() => go(p)}
            key={p}
          >
            <Icon size={17} />
            {label}
            {p === "inbox" && <em>{s.resources.filter(isInInbox).length}</em>}
          </button>
        ))}
        <header className="group">
          <button onClick={() => go("folders")}>我的专题</button>
          <button aria-label="管理专题" onClick={() => go("folders")}>
            <Plus size={14} />
          </button>
        </header>
        {tree("")}
        <div className="bottom">
          <button className="nav" onClick={() => go("settings")}>
            <Gear size={17} />
            设置中心
          </button>
          <small>●　本地模拟工作空间</small>
          <a href="#/home">返回私人工作空间</a>
        </div>
      </aside>
      <main className={"shell" + (panel ? " with-context" : "")}>
        <div className="top">
          <button
            className="mobile"
            aria-label="打开导航"
            onClick={() => S(true)}
          >
            <PanelLeft size={18} />
          </button>
          <small>
            工作空间　/　<b>{name}</b>
          </small>
          <div className="tools">
            <button className="search" onClick={() => go("search")}>
              <Search size={15} />
              <span>搜索工作空间</span>
              <kbd>
                <Command size={10} /> K
              </kbd>
            </button>
            <button aria-label="快速导入" onClick={() => I(true)}>
              <Plus size={17} />
            </button>
            <button
              aria-label="Agent 面板"
              aria-expanded={panel}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const editor =
                  document.querySelector<HTMLTextAreaElement>(
                    "textarea.editor",
                  );
                const selection = editor
                  ? editor.value.slice(
                      editor.selectionStart,
                      editor.selectionEnd,
                    )
                  : window.getSelection()?.toString() || "";
                setContext({
                  selection,
                  draftBody: editor?.value,
                  draftTitle:
                    document.querySelector<HTMLInputElement>("input.big")
                      ?.value,
                });
                A(!panel);
              }}
            >
              <Sparkles size={16} />
            </button>
            <button aria-label="通知" onClick={() => go("notifications")}>
              <Bell size={17} />
            </button>
            <button
              className="avatar"
              aria-label="用户菜单"
              onClick={() => M(!menu)}
            >
              {s.settings.name.slice(0, 1)}
            </button>
          </div>
          {menu && (
            <div className="popover">
              <button onClick={() => go("settings")}>账户设置</button>
              <button
                onClick={() => {
                  sessionStorage.setItem("knowvia.session", "out");
                  go("auth/login");
                }}
              >
                退出演示
              </button>
            </div>
          )}
        </div>
        <div className="content" key={path}>
          {pages[page] || <Home open={() => I(true)} />}
        </div>
      </main>
      {panel && (
        <ContextPanel
          key={path}
          page={page}
          id={id}
          name={name}
          context={context}
          close={() => A(false)}
        />
      )}
      {imp && <Import close={() => I(false)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
