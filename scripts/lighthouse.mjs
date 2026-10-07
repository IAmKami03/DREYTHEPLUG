// Lighthouse (mobile, simulated slow 4G) against a running site.
//
//   node scripts/lighthouse.mjs http://localhost:5175 / /category/phones /product/samsung-galaxy-a55-5g
//
// Chromium is launched by Playwright and Lighthouse attaches to it. Full JSON
// reports are written to test-results/lighthouse/. Exits non-zero if any page
// scores under 90 in a category.
import { mkdirSync, writeFileSync } from "node:fs";
import lighthouse from "lighthouse";
import { chromium } from "@playwright/test";

const [base = "http://localhost:5175", ...paths] = process.argv.slice(2);
const pages = paths.length ? paths : ["/"];
const PORT = 9333;
const MIN = 90;

const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
mkdirSync("test-results/lighthouse", { recursive: true });
let failed = false;

try {
  for (const path of pages) {
    const result = await lighthouse(`${base}${path}`, {
      port: PORT,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      // LH_THROTTLING=devtools applies real throttling instead of simulating it;
      // more reliable when the server runs on the same machine.
      ...(process.env.LH_THROTTLING === "devtools" ? { throttlingMethod: "devtools" } : {}),
    });
    if (!result) throw new Error(`No result for ${path}`);
    const { lhr } = result;
    const name = path === "/" ? "home" : path.replace(/^\//, "").replace(/\W+/g, "-");
    writeFileSync(`test-results/lighthouse/${name}.json`, result.report);

    const scores = Object.values(lhr.categories).map((c) => [c.id, Math.round(c.score * 100)]);
    const metric = (id) => lhr.audits[id]?.displayValue ?? "?";
    console.log(
      `${path}\n  ${scores.map(([id, s]) => `${id} ${s}`).join(" · ")}\n  LCP ${metric("largest-contentful-paint")} · FCP ${metric("first-contentful-paint")} · TBT ${metric("total-blocking-time")} · CLS ${metric("cumulative-layout-shift")}`,
    );
    for (const [id, s] of scores) {
      if (s < MIN) {
        failed = true;
        const audits = lhr.categories[id].auditRefs
          .map((r) => lhr.audits[r.id])
          .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== "informative")
          .slice(0, 8)
          .map((a) => `    - ${a.title}${a.displayValue ? ` (${a.displayValue})` : ""}`);
        console.log(`  ${id} below ${MIN}:\n${audits.join("\n")}`);
      }
    }
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
