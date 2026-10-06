import type { RequestHandler } from "express";

/** Recursively drops keys that could be read as MongoDB operators ($gt, a.b). */
export function stripMongoOperators<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripMongoOperators) as T;
  if (value && typeof value === "object" && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    const clean: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      clean[key] = stripMongoOperators(v);
    }
    return clean as T;
  }
  return value;
}

/** Defence in depth against NoSQL injection; Zod validation is the primary guard. */
export const sanitizeRequest: RequestHandler = (req, _res, next) => {
  if (req.body) req.body = stripMongoOperators(req.body);
  req.params = stripMongoOperators(req.params);
  Object.defineProperty(req, "query", {
    value: stripMongoOperators(req.query),
    writable: true,
    configurable: true,
  });
  next();
};
