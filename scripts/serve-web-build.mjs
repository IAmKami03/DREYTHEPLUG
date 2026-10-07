// Serves the production web build locally, roughly as Vercel does (compressed
// responses, long-cached assets, /api forwarded to the API), for Lighthouse runs.
//
//   npm run build -w @dtp/web
//   API_URL=http://localhost:4100 PORT=5175 node scripts/serve-web-build.mjs
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import compression from "compression";
import express from "express";
import { createRequestHandler } from "@react-router/express";

const root = resolve(import.meta.dirname, "../apps/web/build");
const serverDir = readdirSync(join(root, "server")).find((d) => d.startsWith("nodejs_"));
if (!serverDir) throw new Error("No server build found. Run: npm run build -w @dtp/web");
const build = await import(pathToFileURL(join(root, "server", serverDir, "index.js")).href);

const api = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const port = Number(process.env.PORT ?? 5175);
const app = express();
app.disable("x-powered-by");
app.use(compression());

app.use("/assets", express.static(join(root, "client/assets"), { immutable: true, maxAge: "1y" }));
app.use(express.static(join(root, "client"), { maxAge: "1h" }));

// Minimal /api forwarder (GET/POST with JSON bodies is all the pages need here).
app.use("/api", express.raw({ type: "*/*", limit: "6mb" }), async (req, res) => {
  const headers = { ...req.headers };
  delete headers.host;
  const upstream = await fetch(`${api}/api${req.url}`, {
    method: req.method,
    headers,
    body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
    redirect: "manual",
  });
  res.status(upstream.status);
  upstream.headers.forEach((value, key) => {
    if (!["content-encoding", "content-length", "transfer-encoding"].includes(key)) {
      res.setHeader(key, value);
    }
  });
  const cookies = upstream.headers.getSetCookie?.() ?? [];
  if (cookies.length) res.setHeader("set-cookie", cookies);
  res.send(Buffer.from(await upstream.arrayBuffer()));
});

app.all("/{*splat}", createRequestHandler({ build }));

app.listen(port, () => console.log(`Web build on http://localhost:${port} (API ${api})`));
