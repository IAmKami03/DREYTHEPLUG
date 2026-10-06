import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // One in-memory replica set is shared; run files one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      CLIENT_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: "test-access-secret-that-is-at-least-32-chars",
      JWT_REFRESH_SECRET: "test-refresh-secret-that-is-at-least-32-chars",
      BCRYPT_ROUNDS: "4",
      AUTH_RATE_LIMIT_MAX: "1000",
    },
  },
});
