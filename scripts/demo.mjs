// Runs the whole store locally with no setup: an in-memory database loaded with
// sample data, a demo admin, a fake Paystack, the API and the storefront.
// Nothing is saved: every restart starts fresh.
//
//   npm run demo                       →  http://localhost:5173
//   npm run demo -- --web-port 5175    →  alongside a dev server already on 5173
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    "web-port": { type: "string", default: "5173" },
    "api-port": { type: "string", default: "4100" },
  },
});
const API_PORT = values["api-port"];
const WEB_PORT = values["web-port"];

const run = (name, args, env) => {
  const child = spawn("npm", args, {
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  const prefix = (chunk) =>
    chunk
      .toString()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => `[${name}] ${line}`)
      .join("\n");
  child.stdout.on("data", (c) => console.log(prefix(c)));
  child.stderr.on("data", (c) => console.error(prefix(c)));
  child.on("exit", (code) => {
    console.log(`[${name}] exited (${code}). Stopping the demo.`);
    process.exit(code ?? 0);
  });
  return child;
};

console.log(`
Starting the Dreytheplug demo (first start can take a minute)…

  Store:  http://localhost:${WEB_PORT}
  Admin:  http://localhost:${WEB_PORT}/admin
          e2e.admin@dreytheplug.test / E2eAdminPass1
  Coupon: WELCOME10
  Card payments go to a fake Paystack page; nothing is charged.

Press Ctrl+C to stop. Data resets on every start.
`);

const children = [
  run("api", ["run", "e2e:api", "-w", "@dtp/api"], {
    E2E_API_PORT: API_PORT,
    E2E_WEB_PORT: WEB_PORT,
    LOG_LEVEL: "warn",
  }),
  run("web", ["run", "dev", "-w", "@dtp/web", "--", "--port", WEB_PORT, "--strictPort"], {
    API_PROXY_TARGET: `http://localhost:${API_PORT}`,
    API_URL: `http://localhost:${API_PORT}`,
    VITE_SITE_URL: `http://localhost:${WEB_PORT}`,
  }),
];

const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
