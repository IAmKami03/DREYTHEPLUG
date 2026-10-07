import cookieParser from "cookie-parser";
import cors from "cors";
import express, { Router, type Application } from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { pinoHttp } from "pino-http";
import { API_PREFIX } from "@dtp/shared";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { requireRole } from "./middleware/auth.js";
import { clientIp } from "./middleware/client-ip.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { originCheck } from "./middleware/origin-check.js";
import {
  createAuthLimiter,
  createCheckoutLimiter,
  createGlobalLimiter,
} from "./middleware/rate-limit.js";
import { sanitizeRequest } from "./middleware/sanitize.js";
import { accountRouter } from "./modules/account/account.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { adminCatalogRouter } from "./modules/catalog/admin-catalog.routes.js";
import { catalogRouter } from "./modules/catalog/catalog.routes.js";
import { checkoutRouter } from "./modules/checkout/checkout.routes.js";
import { jobsRouter } from "./modules/jobs/jobs.routes.js";
import { adminOrdersRouter } from "./modules/orders/admin-orders.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { paymentsRouter } from "./modules/payments/payments.routes.js";
import { adminReportsRouter } from "./modules/reports/reports.routes.js";
import { adminSettingsRouter } from "./modules/settings/settings.routes.js";
import { adminUploadsRouter } from "./modules/uploads/uploads.routes.js";
import { adminUsersRouter } from "./modules/users/admin-users.routes.js";

declare module "express-serve-static-core" {
  interface Request {
    /** Raw request bytes, kept for webhook signature checks (Paystack). */
    rawBody?: Buffer;
  }
}

export interface AppOptions {
  rateLimitMax?: number;
  authRateLimitMax?: number;
  checkoutRateLimitMax?: number;
}

export function createApp(options: AppOptions = {}): Application {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet());
  app.use(clientIp(env.PROXY_SECRET));
  app.use(
    cors({
      origin: (origin, callback) => {
        // No Origin header: server-to-server (webhooks, cron, curl). Auth is checked per route.
        if (!origin || env.CLIENT_URL.includes(origin)) return callback(null, true);
        callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
    }),
  );
  if (!env.isTest) {
    app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/health" } }));
  }

  // CSV import is the one route allowed a large body, and only after the role check,
  // so anonymous clients can never make the server buffer 2 MB.
  app.use(
    `${API_PREFIX}/admin/products/import`,
    cookieParser(),
    ...requireRole("staff", "admin"),
    express.json({ limit: "2mb" }),
  );
  app.use(
    express.json({
      limit: "100kb",
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());
  app.use(sanitizeRequest);
  app.use(originCheck(env.CLIENT_URL));

  app.get("/health", (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? "ok" : "degraded", db: dbUp });
  });

  const authLimiter = createAuthLimiter(options.authRateLimitMax ?? env.AUTH_RATE_LIMIT_MAX);

  const v1 = Router();
  v1.use(createGlobalLimiter(options.rateLimitMax ?? env.RATE_LIMIT_MAX));
  v1.use("/auth", authRouter(authLimiter));
  v1.use("/account", accountRouter(authLimiter));
  v1.use("/catalog", catalogRouter());
  v1.use(checkoutRouter());
  const checkoutLimiter = createCheckoutLimiter(
    options.checkoutRateLimitMax ?? env.CHECKOUT_RATE_LIMIT_MAX,
  );
  v1.use(ordersRouter(checkoutLimiter));
  v1.use(jobsRouter());
  v1.use(paymentsRouter());

  const admin = Router();
  admin.use(...requireRole("staff", "admin"));
  admin.get("/ping", (req, res) => {
    res.json({ ok: true, role: req.auth?.role });
  });
  admin.use(adminCatalogRouter());
  admin.use(adminUploadsRouter());
  admin.use(adminOrdersRouter());
  admin.use(adminUsersRouter());
  admin.use(adminReportsRouter());
  admin.use(adminSettingsRouter());
  v1.use("/admin", admin);

  app.use(API_PREFIX, v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
