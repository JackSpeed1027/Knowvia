type Account = { id: string; email: string };
type Workspace = { id: string; name: string };
type Credentials = { email: string; password: string };

export type AuthSession = { account: Account; workspace: Workspace };
export const SESSION_CHANGE_KEY = "knowvia.auth.change";

function announceSessionChange() {
  // 跨标签页只广播随机变更信号，身份及会话仍由服务端读取。
  try {
    localStorage.setItem(SESSION_CHANGE_KEY, crypto.randomUUID());
  } catch {
    // 浏览器禁止本地存储时，当前标签页仍可使用 Cookie 登录。
  }
}

export class AuthRequestError extends Error {
  constructor(readonly status: number) {
    super(`认证接口返回 HTTP ${status}`);
  }
}

export async function request(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...options?.headers },
  });
  if (!response.ok) throw new AuthRequestError(response.status);
  return response;
}

export async function writeRequest(path: string, method: "POST" | "PATCH", body?: object) {
  // 登录会轮换会话和 CSRF 令牌。每次写请求按当前 Cookie 获取令牌。
  const response = await request("/auth/csrf");
  const csrf: { headerName: string; token: string } = await response.json();
  return request(path, {
    method,
    headers: {
      [csrf.headerName]: csrf.token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function readSession(signal?: AbortSignal): Promise<AuthSession | null> {
  let account: Account;
  try {
    account = await (await request("/auth/me", { signal })).json();
  } catch (error) {
    if (error instanceof AuthRequestError && error.status === 401) return null;
    throw error;
  }
  const workspace: Workspace = await (await request("/me/workspace", { signal })).json();
  return { account, workspace };
}

export const register = (credentials: Credentials) => writeRequest("/auth/register", "POST", credentials);
export const resend = (email: string) => writeRequest("/auth/verification/resend", "POST", { email });
export async function login(credentials: Credentials) {
  await writeRequest("/auth/login", "POST", credentials);
  announceSessionChange();
}

export async function logout() {
  await writeRequest("/auth/logout", "POST");
  announceSessionChange();
}
