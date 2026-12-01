import { useEffect, useState, type FormEvent } from "react";
import { Section } from "../components/shared";
import { AuthRequestError } from "../services/authApi";
import { modelSettingsApi } from "../services/modelSettingsApi";
import { modelFailureMessages } from "../services/modelFeedback";

/** 密钥由密码输入框临时持有。保存请求结束后清空，页面只读回配置状态。 */
export function ModelSettings({ onExpired }: { onExpired: () => void }) {
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof modelSettingsApi.read>>>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [providerId, setProviderId] = useState("");
  const [model, setModel] = useState("");
  const provider = settings?.providers.find((entry) => entry.id === providerId);
  const active = settings?.providers.find((entry) => entry.active);

  useEffect(() => {
    const controller = new AbortController();
    modelSettingsApi.read(controller.signal).then((loaded) => {
      if (controller.signal.aborted) return;
      setSettings(loaded);
      const initial = loaded.providers.find((entry) => entry.active) ?? loaded.providers[0];
      setProviderId(initial.id);
      setModel(initial.model);
    }).catch((failure: unknown) => {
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
      else if (failure instanceof AuthRequestError && failure.status === 400) setError("请检查供应商、模型名称或 API 密钥格式。");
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
      setSettings(await modelSettingsApi.save(providerId, model, key));
      setModel(model.trim());
      setNotice("模型配置已保存，并将用于新的 AI 请求。");
    });
  }

  return (
    <Section title="AI 模型">
      {!settings && !error && <p role="status">正在读取配置…</p>}
      {settings && provider && (
        <>
          <p className="resource-meta">当前默认模型 · {active ? `${active.label} / ${active.model}` : settings.defaultAvailable ? "服务器模型" : "尚未配置"}</p>
          <div className="real-workspace-form">
            <label htmlFor="model-provider">供应商</label>
            <select id="model-provider" value={providerId} disabled={busy} onChange={(event) => {
              const next = settings.providers.find((entry) => entry.id === event.target.value);
              if (!next) return;
              setProviderId(next.id);
              setModel(next.model);
              setError("");
              setNotice("");
            }}>
              {settings.providers.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}{entry.configured ? "（已配置）" : ""}</option>)}
            </select>
          </div>
          <form key={providerId} className="real-workspace-form" onSubmit={save} autoComplete="off">
            <label htmlFor="model-name">模型 ID</label>
            <input id="model-name" value={model} required maxLength={120} spellCheck={false} disabled={busy}
              onChange={(event) => setModel(event.target.value)} />
            <label htmlFor="model-api-key">API 密钥</label>
            <input id="model-api-key" name="apiKey" type="password" autoComplete="new-password"
              placeholder={provider.configured ? "已保存，留空可沿用" : undefined}
              minLength={8} maxLength={256} spellCheck={false} required={!provider.configured} disabled={busy} />
            <div className="bar">
              <button className="primary" type="submit" disabled={busy}>保存并设为默认</button>
              {provider.configured && <button type="button" disabled={busy || model.trim() !== provider.model} onClick={() => void perform(async () => {
                const result = await modelSettingsApi.test(providerId);
                if (result.connected) setNotice(provider.testMayBill ? "模型测试请求已被接受。" : "连接成功，供应商已列出所选模型。");
                else {
                  const message = modelFailureMessages[result.errorCode ?? ""] ?? "连接测试失败，请稍后重试。";
                  setError(`${message}${result.httpStatus ? `（HTTP ${result.httpStatus}）` : ""}${result.retryAfterSeconds ? `供应商建议至少等待 ${result.retryAfterSeconds} 秒。` : ""}`);
                }
              })}>测试已保存配置</button>}
            </div>
            {provider.testMayBill && <small className="resource-meta">连接测试会发送一条短消息，可能消耗少量额度。</small>}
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
