import { useEffect, useState, type FormEvent } from "react";
import { Section } from "../components/shared";
import { AuthRequestError } from "../services/authApi";
import { modelSettingsApi } from "../services/modelSettingsApi";

const testErrors: Record<string, string> = {
  model_auth: "DeepSeek 未接受该密钥，请更换后重试。",
  model_missing: "连接可用，但 DeepSeek 模型列表中没有当前模型。",
  model_rate_limit: "DeepSeek 暂时限流，请稍后重试。",
  model_timeout: "连接 DeepSeek 超时，请稍后重试。",
  model_unavailable: "暂时无法连接 DeepSeek。",
  credential_unavailable: "先前保存的密钥暂时无法读取，请检查服务器加密配置。",
};

/** 密钥由密码输入框临时持有。保存请求结束后清空，页面只读回配置状态。 */
export function ModelSettings({ onExpired }: { onExpired: () => void }) {
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof modelSettingsApi.read>>>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    modelSettingsApi.read(controller.signal).then(setSettings).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else setError("暂时无法读取模型配置。");
    });
    return () => controller.abort();
  }, [onExpired, refresh]);

  async function perform(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
    } catch (failure) {
      if (failure instanceof AuthRequestError && failure.status === 401) onExpired();
      else if (failure instanceof AuthRequestError && failure.status === 400) setError("请检查 DeepSeek 密钥格式。");
      else if (failure instanceof AuthRequestError && failure.status === 503) setError("服务器暂时无法安全保存密钥，请检查加密配置。");
      else setError("暂时无法完成操作，请重试。");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const key = String(new FormData(form).get("apiKey") ?? "").trim();
    form.reset();
    void perform(async () => {
      setSettings(await modelSettingsApi.save(key));
      setNotice("密钥已保存。你可以测试与 DeepSeek 的连接。");
    });
  }

  return (
    <Section title="AI 模型">
      <h3>DeepSeek 官方 API</h3>
      {!settings && !error && <p role="status">正在读取配置…</p>}
      {settings && (
        <>
          <p>模型 · {settings.model}</p>
          <p>{settings.configured ? "已保存个人密钥" : settings.defaultAvailable ? "未保存个人密钥，阅读辅助当前使用服务器模型" : "尚未保存密钥"}</p>
          <form className="real-workspace-form" onSubmit={save} autoComplete="off">
            <label htmlFor="deepseek-api-key">DeepSeek API 密钥</label>
            <input id="deepseek-api-key" name="apiKey" type="password" autoComplete="new-password"
              minLength={8} maxLength={256} spellCheck={false} required disabled={busy} />
            <div className="bar">
              <button className="primary" type="submit" disabled={busy}>{settings.configured ? "更换密钥" : "保存密钥"}</button>
              {settings.configured && <button type="button" disabled={busy} onClick={() => void perform(async () => {
                const result = await modelSettingsApi.test();
                if (result.connected) setNotice("鉴权通过，DeepSeek 模型可用。");
                else setError(testErrors[result.errorCode ?? ""] ?? "连接测试失败，请稍后重试。");
              })}>测试连接</button>}
            </div>
          </form>
        </>
      )}
      {busy && <p role="status">正在处理…</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error} {!settings && <button type="button" onClick={() => {
        setError("");
        setRefresh((value) => value + 1);
      }}>重试读取</button>}</p>}
    </Section>
  );
}
