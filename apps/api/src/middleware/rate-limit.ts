import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { ApiErrorBody } from "@dtp/shared";

const WINDOW_MS = 15 * 60 * 1000;

function limiter(max: number, message: string, skipSuccessfulRequests = false) {
  const body: ApiErrorBody = { error: { code: "RATE_LIMITED", message } };
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    message: body,
    // The visitor's IP (see client-ip.ts); IPv6 addresses are grouped by /56 subnet.
    keyGenerator: (req) => ipKeyGenerator(req.clientIp ?? req.ip ?? "unknown"),
  });
}

export const createGlobalLimiter = (max: number) =>
  limiter(max, "Too many requests. Please slow down and try again shortly.");

/** Stricter limiter for sign-in, sign-up and password reset. */
export const createAuthLimiter = (max: number) =>
  limiter(max, "Too many attempts. Please wait 15 minutes and try again.");

/** Checkout gets its own limiter (used from Phase 3). */
export const createCheckoutLimiter = (max: number) =>
  limiter(max, "Too many checkout attempts. Please wait a few minutes and try again.");
