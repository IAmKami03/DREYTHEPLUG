import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.API_PROXY_TARGET || "http://localhost:4000";

  return {
    plugins: [tailwindcss(), reactRouter()],
    resolve: { tsconfigPaths: true },
    server: {
      port: 5173,
      // Same-origin /api in dev, mirroring the Vercel rewrite in production,
      // so auth cookies are first-party and SameSite=Lax works.
      proxy: { "/api": { target: apiTarget, changeOrigin: false } },
    },
  };
});
