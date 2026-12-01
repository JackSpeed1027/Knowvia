import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "KNOWVIA_DEV_");

  // 浏览器请求相对路径。开发代理目标可覆盖，且只由 Vite 服务端读取。
  return {
    server: {
      proxy: {
        "^/api/": env.KNOWVIA_DEV_API_TARGET || "http://127.0.0.1:8080",
      },
    },
  };
});
