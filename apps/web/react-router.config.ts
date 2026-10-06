import type { Config } from "@react-router/dev/config";
import { vercelPreset } from "@vercel/react-router/vite";

export default {
  // Server-render every storefront page so product and category pages are indexable.
  ssr: true,
  presets: [vercelPreset()],
  // React Router 7 with v8 behaviour opted in early, so upgrading to v8 (once
  // Vercel's preset supports it) is a version bump rather than a migration.
  future: {
    v8_middleware: true,
    v8_passThroughRequests: true,
    v8_splitRouteModules: true,
    v8_trailingSlashAwareDataRequests: true,
    v8_viteEnvironmentApi: true,
  },
} satisfies Config;
