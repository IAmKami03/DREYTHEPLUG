import { defineConfig, devices } from "@playwright/test";

const API_PORT = 4100;
const WEB_PORT = 5174;

/**
 * End-to-end tests against a disposable stack: an in-memory database seeded
 * with sample data, the API on :4100 and the storefront dev server on :5174
 * (separate ports, so they don't clash with `npm run dev`).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  // One shared, stateful stack (stock, orders): run specs one after another.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
  webServer: [
    {
      command: "npm run e2e:api -w @dtp/api",
      url: `http://localhost:${API_PORT}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: { E2E_API_PORT: String(API_PORT), E2E_WEB_PORT: String(WEB_PORT) },
    },
    {
      command: `npm run dev -w @dtp/web -- --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        API_URL: `http://localhost:${API_PORT}`,
        VITE_SITE_URL: `http://localhost:${WEB_PORT}`,
      },
    },
  ],
});
