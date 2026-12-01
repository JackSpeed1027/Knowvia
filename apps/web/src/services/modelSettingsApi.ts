import { request, writeRequest } from "./authApi";

const path = "/me/workspace/model";
export type ProviderSettings = {
  id: string; label: string; model: string; configured: boolean; active: boolean; testMayBill: boolean;
};
type Settings = { configured: boolean; defaultAvailable: boolean; model: string; providers: ProviderSettings[] };
type ConnectionTest = { connected: boolean; errorCode: string | null; httpStatus: number | null; retryAfterSeconds: number | null };

/** 服务端按会话选空间，客户端只在保存请求中传一次密钥。 */
export const modelSettingsApi = {
  read: async (signal: AbortSignal): Promise<Settings> => (await request(path, { signal })).json(),
  save: async (provider: string, model: string, apiKey: string): Promise<Settings> =>
    (await writeRequest(path, "POST", { provider, model, apiKey })).json(),
  test: async (provider: string): Promise<ConnectionTest> =>
    (await writeRequest(path + "/test?" + new URLSearchParams({ provider }), "POST")).json(),
};
