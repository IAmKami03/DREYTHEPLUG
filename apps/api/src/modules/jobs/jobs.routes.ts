import { timingSafeEqual } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { env } from "../../config/env.js";
import { AppError, unauthorized } from "../../lib/errors.js";
import { expireOverdueOrders } from "../orders/order.service.js";

/** Scheduled jobs authenticate with a shared secret header (no cookies, no Origin). */
const requireJobsSecret: RequestHandler = (req, _res, next) => {
  if (!env.JOBS_SECRET)
    return next(new AppError(503, "JOBS_DISABLED", "JOBS_SECRET is not configured."));
  const given = Buffer.from(req.get("x-jobs-secret") ?? "");
  const expected = Buffer.from(env.JOBS_SECRET);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return next(unauthorized("Invalid job secret"));
  next();
};

export function jobsRouter(): Router {
  const router = Router();

  /** Called every 15 minutes by the scheduler (GitHub Actions, or a Render cron job). */
  router.post("/jobs/expire-orders", requireJobsSecret, async (_req, res) => {
    const expired = await expireOverdueOrders({}, 500);
    res.json({ expired });
  });

  return router;
}
