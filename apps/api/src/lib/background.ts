import { logger } from "./logger.js";

const pending = new Set<Promise<unknown>>();

/**
 * Runs work (emails, PDFs) after the response without blocking it. Failures
 * are logged, never thrown. Tests call flushBackground() to wait for it.
 */
export function runInBackground(name: string, task: () => Promise<unknown>): void {
  const p = (async () => {
    try {
      await task();
    } catch (err) {
      logger.error({ err, task: name }, "Background task failed");
    }
  })();
  pending.add(p);
  void p.finally(() => pending.delete(p));
}

export async function flushBackground(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}
