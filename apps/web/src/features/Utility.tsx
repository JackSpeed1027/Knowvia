import { GitHubSettings } from "./GitHubSettings";
import { Theme } from "../components/Theme";
import { useState } from "react";
import { useWorkspace, update } from "../services/workspace";
import { go, Section, Empty, notify } from "../components/shared";
export function Search() {
  const s = useWorkspace(),
    [q, Q] = useState(""),
    [type, T] = useState("");
  const items = [
    ...s.resources.map((r) => ({
      title: r.title,
      body: r.summary,
      tag: r.tags.join(" · "),
      folder: r.folders[0],
      type: "资料",
      path: "resource/" + r.id,
    })),
    ...s.notes.map((n) => ({
      title: n.title,
      body: n.body,
      tag: n.tags.join(" · "),
      folder: n.folder,
      type: "笔记",
      path: "note/" + n.id,
    })),
    ...s.tasks
      .filter((t) => t.status === "已完成")
      .map((t) => ({
        title: t.title,
        body: "已完成的模拟研究报告",
        tag: "",
        folder: t.scope,
        type: "AI 成果",
        path: "task/" + t.id,
      })),
    ...s.folders.map((f) => ({
      title: f.title,
      body: "专题工作空间",
      tag: "",
      folder: f.parent,
      type: "文件夹",
      path: "folder/" + f.id,
    })),
  ].filter(
    (x) =>
      (!type || x.type === type) &&
      (x.title + x.body + x.tag).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <h1>全局搜索</h1>
      <div className="bar">
        <input
          autoFocus
          placeholder="搜索资料、笔记、专题与研究成果"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select value={type} onChange={(e) => T(e.target.value)}>
          {["", "资料", "笔记", "AI 成果", "文件夹"].map((t) => (
            <option key={t} value={t}>
              {t || "所有类型"}
            </option>
          ))}
        </select>
      </div>
      <Section title={"关键词结果 · " + items.length}>
        {items.map((x) => (
          <button key={x.path} className="row" onClick={() => go(x.path)}>
            <span>
              <small>
                {x.type} · {s.folders.find((f) => f.id === x.folder)?.title}{" "}
                {x.tag}
              </small>
              <b>{x.title}</b>
              <small>{x.body.slice(0, 100)}</small>
            </span>
          </button>
        ))}
        {!items.length && <Empty />}
      </Section>
    </>
  );
}
export function Alerts() {
  const s = useWorkspace();
  return (
    <>
      <h1>通知中心</h1>
      <Section title="工作空间动态">
        <button
          onClick={() =>
            update((v) => v.alerts.forEach((a) => (a.read = true)))
          }
        >
          全部标为已读
        </button>
        {s.alerts.map((a, i) => (
          <button
            className="row"
            key={i}
            onClick={() => {
              update((v) => {
                v.alerts[i].read = true;
              });
              go(a.target);
            }}
          >
            <span className="pill">{a.read ? "已读" : "未读"}</span>
            {a.title}
          </button>
        ))}
      </Section>
    </>
  );
}
export function Settings() {
  const s = useWorkspace(),
    [tab, T] = useState("账户"),
    [v, V] = useState({ ...s.settings, branch: s.settings.branch ?? "main" });
  function field(
    key: "name" | "email" | "repo" | "dir" | "provider" | "primary" | "backup",
    label: string,
  ) {
    return (
      <label>
        {label}
        <input
          required
          value={v[key]}
          onChange={(e) => V({ ...v, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <h1>设置中心</h1>
      <div className="tabs">
        {["账户", "AI 模型", "GitHub", "数据管理"].map((x) => (
          <button
            key={x}
            className={tab === x ? "active" : ""}
            onClick={() => T(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <Section title={tab}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            update((s) => (s.settings = v));
            notify("演示设置已保存");
          }}
        >
          {tab === "账户" ? (
            <>
              <Theme />
              {field("name", "显示名称")}
              {field("email", "演示邮箱")}
              <button type="button" onClick={() => go("auth/reset")}>
                密码管理
              </button>
            </>
          ) : tab === "AI 模型" ? (
            <>
              {field("provider", "Provider")}
              {field("primary", "主模型")}
              {field("backup", "备用模型")}
              <label>
                默认模式
                <select
                  value={v.mode}
                  onChange={(e) => V({ ...v, mode: e.target.value })}
                >
                  {["自动", "简单", "复杂"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                API Key 配置
                <select
                  value={v.credential}
                  onChange={(e) => V({ ...v, credential: e.target.value })}
                >
                  <option>内置演示凭据</option>
                  <option>模拟未配置</option>
                </select>
              </label>
            </>
          ) : tab === "GitHub" ? (
            <GitHubSettings rules={v} change={V} />
          ) : (
            <>
              <p>演示数据仅保存在当前浏览器。请勿输入真实凭据。</p>
              <button
                type="button"
                onClick={() => {
                  const a = document.createElement("a"),
                    url = URL.createObjectURL(
                      new Blob([JSON.stringify(s, null, 2)], {
                        type: "application/json",
                      }),
                    );
                  a.href = url;
                  a.download = "knowvia-demo.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                导出演示数据
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("演示账号删除确认流程？本次不清除数据。"))
                    notify("已完成删除流程演示");
                }}
              >
                演示账号删除
              </button>
            </>
          )}
          {tab !== "数据管理" && <button className="primary">保存设置</button>}
        </form>
      </Section>
    </>
  );
}
export function Auth({ mode }: { mode: string }) {
  const [email, E] = useState(""),
    [msg, M] = useState("");
  return (
    <main className="auth card">
      <strong>Knowvia</strong>
      <h1>
        {mode === "reset"
          ? "找回密码"
          : mode === "register"
            ? "注册工作空间"
            : "登录工作空间"}
      </h1>
      <p>本地模拟账号 · 请使用演示邮箱和密码</p>
      {import.meta.env.DEV && <p><a href="#/auth-debug">调试真实账户</a></p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "reset") {
            M("已模拟密码重置请求。");
            return;
          }
          sessionStorage.setItem("knowvia.session", "demo");
          go("home");
        }}
      >
        <label>
          邮箱
          <input
            required
            type="email"
            value={email}
            onChange={(e) => E(e.target.value)}
          />
        </label>
        {mode !== "reset" && (
          <label>
            密码
            <input
              required
              type="password"
              minLength={8}
              placeholder="至少 8 位演示密码"
            />
          </label>
        )}
        <button className="primary">继续</button>
      </form>
      <p>{msg}</p>
      <div className="bar">
        {[
          ["login", "登录"],
          ["register", "注册"],
          ["reset", "忘记密码"],
        ].map(([path, title]) => (
          <button key={path} onClick={() => go("auth/" + path)}>
            {title}
          </button>
        ))}
      </div>
    </main>
  );
}
