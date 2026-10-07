import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { RequestHandler } from "express";

declare module "express-serve-static-core" {
  interface Request {
    /** The visitor's IP, used for rate limiting. */
    clientIp?: string;
  }
}

/**
 * In production the storefront's /api calls arrive through Vercel's rewrite,
 * so every visitor would appear to come from Vercel's IPs. The rewrite (and
 * server-side rendering) send a shared secret, and only then do we use the
 * visitor IP they forward. Anyone calling Render directly can't spoof it.
 */
export function clientIp(proxySecret: string | undefined): RequestHandler {
  const expected = proxySecret ? Buffer.from(proxySecret) : undefined;
  return (req, _res, next) => {
    req.clientIp = req.ip;
    const given = req.get("x-proxy-secret");
    if (expected && given) {
      const g = Buffer.from(given);
      const forwarded = req.get("x-real-ip")?.trim();
      if (
        g.length === expected.length &&
        timingSafeEqual(g, expected) &&
        forwarded &&
        isIP(forwarded)
      ) {
        req.clientIp = forwarded;
      }
    }
    next();
  };
}
