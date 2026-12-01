import { request, writeRequest } from "./authApi";

const path = "/me/workspace/model";
type Settings = { configured: boolean; defaultAvailable: boolean; model: string };
type ConnectionTest = { connected: boolean; errorCode: string | null };

/** 服务端按会话选空间，客户端只在保存请求中传一次密钥。 */
export const modelSettingsApi = {
  read: async (signal: AbortSignal): Promise<Settings> => (await request(path, { signal })).json(),
  save: async (apiKey: string): Promise<Settings> => (await writeRequest(path, "POST", { apiKey })).json(),
  test: async (): Promise<ConnectionTest> => (await writeRequest(path + "/test", "POST")).json(),
};
