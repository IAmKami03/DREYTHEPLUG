import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Absolute path to apps/api/assets, whether running from src/ (tsx, tests) or
 * the bundled dist/server.js.
 */
function findAssetsDir(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, "assets");
    if (existsSync(path.join(candidate, "fonts"))) return candidate;
    dir = path.dirname(dir);
  }
  throw new Error("Could not find apps/api/assets");
}

export const ASSETS_DIR = findAssetsDir();
export const asset = (...parts: string[]) => path.join(ASSETS_DIR, ...parts);
