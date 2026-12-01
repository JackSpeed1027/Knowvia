import { lazy, Suspense, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { AuthDebug } from "./features/AuthDebug";
import { LibraryDebug } from "./features/LibraryDebug";
import { WorkspaceApp } from "./features/WorkspaceApp";
import "./components/Theme";
import "./style.css";

// 演示模块按需加载，正式入口启动时不会读取演示资料。
const DemoApp = lazy(() => import("./DemoApp"));

function currentHash() {
  return location.hash.replace(/^#\/?/, "") || "home";
}

function subscribeToHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** 入口决定使用真实会话、开发调试还是本机演示数据。 */
function Root() {
  const path = useSyncExternalStore(subscribeToHash, currentHash);
  if (import.meta.env.DEV && path === "auth-debug") return <AuthDebug />;
  if (import.meta.env.DEV && path === "library-debug") return <LibraryDebug />;
  if (path === "demo" || path.startsWith("demo/")) {
    return <Suspense fallback={<main className="auth card"><p role="status">正在打开演示空间…</p></main>}><DemoApp /></Suspense>;
  }
  return <WorkspaceApp path={path} />;
}

createRoot(document.getElementById("root")!).render(<Root />);
