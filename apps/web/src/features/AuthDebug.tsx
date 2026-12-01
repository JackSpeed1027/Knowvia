import { useEffect, useState, type FormEvent } from "react";
import {
  AuthRequestError,
  login,
  logout,
  readSession,
  register,
  resend,
  type AuthSession,
} from "../services/authApi";

type Mode = "login" | "register" | "resend";

const labels: Record<Mode, string> = {
  login: "登录",
  register: "注册",
  resend: "重发验证邮件",
};

function messageForError(error: unknown) {
  if (!(error instanceof AuthRequestError)) return "无法连接认证服务，请检查 Java 后端和 Vite 代理。";
  switch (error.status) {
    case 400:
      return "请检查邮箱格式和密码长度。";
    case 401:
      return "登录失败，请检查邮箱和密码，并确认已经验证邮箱。";
    case 403:
      return "请求验证失败，请重新尝试。";
    case 429:
      return "请求过于频繁，请稍后再试。";
    default:
      return `认证服务暂时不可用（HTTP ${error.status}），请检查后端日志。`;
  }
}

/** 正式入口与开发调试共用认证表单，登录后的交接由入口决定。 */
export function AuthDebug({ initialMode = "login", onAuthenticated }: {
  initialMode?: Mode;
  onAuthenticated?: (session: AuthSession) => void;
} = {}) {
  const formal = Boolean(onAuthenticated);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checking, setChecking] = useState(!formal);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (formal) return;
    const controller = new AbortController();
    readSession(controller.signal)
      .then(setSession)
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(messageForError(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [formal, reloadKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    const address = email.trim();
    try {
      if (mode === "login") {
        await login({ email: address, password });
        const next = await readSession();
        if (!next) throw new AuthRequestError(401);
        if (onAuthenticated) onAuthenticated(next);
        else setSession(next);
      } else {
        if (mode === "register") await register({ email: address, password });
        else await resend(address);
        setNotice(formal
          ? "请求已受理。如果邮箱需要验证，请查收验证邮件，确认后返回登录。"
          : "请求已受理。如果邮箱需要验证，请到 Mailpit 查收并确认，然后回来登录。");
        setMode("login");
      }
      setPassword("");
    } catch (failure) {
      setError(messageForError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      setSession(null);
      setNotice("已退出登录。");
    } catch (failure) {
      setError(messageForError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth card">
      <strong>Knowvia</strong>
      <h1>{formal ? labels[mode] + (mode === "resend" ? "" : " Knowvia") : session ? "当前会话" : "真实账户调试"}</h1>
      {checking ? <p role="status">正在检查登录状态…</p> : session ? (
        <>
          <p>登录邮箱：{session.account.email}</p>
          <p>工作空间：{session.workspace.name}</p>
          <p>空间 ID：<code style={{ overflowWrap: "anywhere" }}>{session.workspace.id}</code></p>
          <p><a href="#/library-debug">调试资料库与收件箱</a></p>
          <button type="button" className="primary" disabled={busy} onClick={signOut}>退出登录</button>
        </>
      ) : (
        <>
          {!formal && <p>连接本地 Java 后端。注册后请在 Mailpit 确认验证邮件。</p>}
          <form onSubmit={submit}>
            <label>
              邮箱
              <input
                required type="email" autoComplete="username" maxLength={254}
                value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy}
              />
            </label>
            {mode !== "resend" && (
              <label>
                密码
                <input
                  required type="password" minLength={mode === "register" ? 12 : undefined}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy}
                />
              </label>
            )}
            <button className="primary" disabled={busy}>{busy ? "正在提交…" : labels[mode]}</button>
          </form>
          <div className="bar">
            {(Object.keys(labels) as Mode[]).filter((option) => option !== mode).map((option) => (
              <button type="button" key={option} disabled={busy} onClick={() => {
                setMode(option);
                setPassword("");
                setError("");
                setNotice("");
              }}>{labels[option]}</button>
            ))}
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <>
          <p role="alert">{error}</p>
          {!formal && <button type="button" disabled={busy || checking} onClick={() => {
            setError("");
            setChecking(true);
            setReloadKey((key) => key + 1);
          }}>重新检查会话</button>}
        </>
      )}
      <p><a href="#/demo/home">打开演示空间</a></p>
      {!formal && <p><a href="#/auth/login">打开正式登录页</a></p>}
    </main>
  );
}
