import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";

async function main(): Promise<void> {
  if (!env.MONGO_URI) {
    logger.fatal("MONGO_URI is not set. Copy apps/api/.env.example to apps/api/.env.");
    process.exit(1);
  }
  await connectDB(env.MONGO_URI);

  if (env.paystackReady) {
    const mode = env.paystackTestMode ? "test" : "live";
    if (env.isProduction === env.paystackTestMode) {
      logger.warn(
        `Paystack is using ${mode} keys in ${env.NODE_ENV}. Check PAYSTACK_SECRET_KEY before taking real orders.`,
      );
    } else {
      logger.info(`Paystack enabled (${mode} mode)`);
    }
  }

  const server = createApp().listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, "Shutting down");
    server.close(() => {
      void disconnectDB().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err: unknown) => {
  logger.fatal({ err }, "Failed to start API");
  process.exit(1);
});
