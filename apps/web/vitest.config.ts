import { defineConfig } from "vitest/config";

// Kept separate from vite.config.ts: the React Router plugin is not needed for component tests.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    include: ["app/**/*.test.{ts,tsx}"],
    css: false,
    testTimeout: 15_000,
  },
});
