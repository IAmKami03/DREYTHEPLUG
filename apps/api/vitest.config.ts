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
      RATE_LIMIT_MAX: "10000",
      // Fake credentials: signing is a local hash, nothing is sent to Cloudinary in tests.
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "123456789",
      CLOUDINARY_API_SECRET: "test-cloudinary-secret",
      SEARCH_MODE: "text",
      JOBS_SECRET: "test-jobs-secret-at-least-24-chars",
      CHECKOUT_RATE_LIMIT_MAX: "10000",
      // Paystack calls go to the fake server started in tests/paystack.test.ts.
      PROXY_SECRET: "test-proxy-secret-at-least-24-chars",
      PAYSTACK_ENABLED: "true",
      PAYSTACK_SECRET_KEY: "sk_test_fake_key_for_automated_tests",
      PAYSTACK_BASE_URL: "http://127.0.0.1:4799",
    },
  },
});
