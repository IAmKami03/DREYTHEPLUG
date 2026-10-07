import { deploymentEnv, routes, type VercelConfig } from "@vercel/config/v1";

/**
 * Vercel project configuration (the project's Root Directory is apps/web).
 *
 * /api/* is forwarded to the Express API on Render, so the browser only ever
 * talks to the storefront's own domain and the httpOnly auth cookies are
 * first-party. API_URL is read at build time; PROXY_SECRET is attached to
 * each forwarded request at run time (it never reaches the browser).
 */
const apiUrl = (process.env.API_URL ?? "").replace(/\/$/, "");
if (process.env.VERCEL && !/^https:\/\//.test(apiUrl)) {
  throw new Error("Set API_URL (https://…) in the Vercel project settings.");
}

export const config: VercelConfig = {
  framework: "react-router",
  // Frankfurt: closest to Nigeria, and next to the API on Render and the database on Atlas.
  regions: ["fra1"],
  // With request headers, the helper returns a route-with-transforms object, which
  // Vercel accepts here (as in its docs) but @vercel/config's types don't yet allow.
  rewrites: [
    routes.rewrite("/api/(.*)", `${apiUrl || "http://localhost:4000"}/api/$1`, {
      requestHeaders: { "x-proxy-secret": deploymentEnv("PROXY_SECRET") },
    }),
  ] as NonNullable<VercelConfig["rewrites"]>,
  headers: [
    // Fingerprinted build output never changes.
    routes.cacheControl("/assets/(.*)", { public: true, maxAge: "1 year", immutable: true }),
    // Logos and icons can change when the brand files are regenerated.
    routes.cacheControl("/brand/(.*)", { public: true, maxAge: "1 week" }),
  ],
};
