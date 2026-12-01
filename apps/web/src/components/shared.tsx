import { useEffect, useRef, type ReactNode } from "react";
import {
  FileText,
  Film,
  Globe,
  FileCode,
  BookOpen,
  ArrowUpRight,
} from "lucide-react";
import type { Resource } from "../services/data";
export const go = (path: string) => {
  // 原型内部导航保持在演示命名空间，避免误跳到真实账户页面。
  const demoPrefix = /^#\/?demo(?:\/|$)/.test(location.hash) ? "/demo" : "";
  location.hash = demoPrefix + "/" + path;
};
export const notify = (message: string) =>
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
export function Modal({
  title,
  close,
  children,
  className,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close} className={className}>
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={close} aria-label="关闭">
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function IconTile({ type }: { type: string }) {
  const I =
    { 视频: Film, 网页: Globe, PDF: BookOpen, Markdown: FileCode }[type] ||
    FileText;
  return (
    <span className={"tile t" + type}>
      <I size={19} />
    </span>
  );
}
export function Row({ r }: { r: Resource }) {
  return (
    <button className="row" onClick={() => go("resource/" + r.id)}>
      <IconTile type={r.type} />
      <span>
        <b>{r.title}</b>
        <small>
          {r.type}　·　{r.author || "个人导入"}　·　{r.date}
        </small>
      </span>
      <ArrowUpRight size={15} />
    </button>
  );
}
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <header>
        <h2>{title}</h2>
        {action && (
          <button className="link" onClick={action}>
            查看全部 →
          </button>
        )}
      </header>
      {children}
    </section>
  );
}
export const Empty = () => <p className="empty">暂无匹配内容</p>;
