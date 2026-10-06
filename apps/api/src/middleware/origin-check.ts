import type { RequestHandler } from "express";
import { forbidden } from "../lib/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard for cookie-authenticated requests: a state-changing request that
 * carries an Origin header must come from the storefront. Server-to-server calls
 * (e.g. payment webhooks) send no Origin and are authenticated separately.
 */
export function originCheck(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    const origin = req.get("origin");
    if (SAFE_METHODS.has(req.method) || !origin || allowed.has(origin)) return next();
    next(forbidden("Request origin not allowed"));
  };
}
