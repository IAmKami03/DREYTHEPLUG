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

/** A low-level route that sets a response header and lets routing carry on. */
const cacheRoute = (pathPrefix: string, cacheControl: string) => ({
  src: `^/${pathPrefix}/(.*)$`,
  headers: { "Cache-Control": cacheControl },
  continue: true,
});

export const config: VercelConfig = {
  framework: "react-router",
  // Frankfurt: closest to Nigeria, and next to the API on Render and the database on Atlas.
  regions: ["fra1"],
  // Setting a request header on a rewrite needs Vercel's low-level `routes` format,
  // which can't be mixed with `rewrites`/`headers`, so everything lives here.
  // Header routes come first with `continue`, so later routes still run.
  routes: [
    // Fingerprinted build output never changes.
    cacheRoute("assets", "public, max-age=31536000, immutable"),
    // Logos and icons can change when the brand files are regenerated.
    cacheRoute("brand", "public, max-age=604800"),
    routes.rewrite("/api/(.*)", `${apiUrl || "http://localhost:4000"}/api/$1`, {
      requestHeaders: { "x-proxy-secret": deploymentEnv("PROXY_SECRET") },
    }),
  ],
};
