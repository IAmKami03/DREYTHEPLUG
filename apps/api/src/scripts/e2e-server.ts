/**
 * Disposable API for end-to-end tests: an in-memory MongoDB replica set
 * (transactions work), the sample catalogue, delivery zones, test bank details
 * and a test admin account. Never use outside local testing.
 *
 *   npm run e2e:api -w @dtp/api      (Playwright starts this itself)
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";

if (process.env.NODE_ENV === "production") {
  console.error("e2e-server must never run in production.");
  process.exit(1);
}

// Test-only configuration, set before the app reads its environment.
const PORT = process.env.E2E_API_PORT ?? "4100";
const PAYSTACK_PORT = Number(process.env.E2E_PAYSTACK_PORT ?? "4101");
const PAYSTACK_KEY = "sk_test_e2e_fake_paystack_key";
const WEB_PORT = process.env.E2E_WEB_PORT ?? "5174";
Object.assign(process.env, {
  NODE_ENV: "development",
  PORT,
  CLIENT_URL: `http://localhost:${WEB_PORT}`,
  JWT_ACCESS_SECRET: "e2e-access-secret-not-for-production-use",
  JWT_REFRESH_SECRET: "e2e-refresh-secret-not-for-production-use",
  BCRYPT_ROUNDS: "4",
  AUTH_RATE_LIMIT_MAX: "1000",
  CHECKOUT_RATE_LIMIT_MAX: "1000",
  RATE_LIMIT_MAX: "100000",
  LOG_LEVEL: process.env.LOG_LEVEL ?? "warn",
  SEARCH_MODE: "text",
  BREVO_API_KEY: "",
  CLOUDINARY_CLOUD_NAME: "",
  // Card payments go to a local fake Paystack (real Paystack can't reach localhost webhooks).
  PAYSTACK_ENABLED: "true",
  PAYSTACK_SECRET_KEY: PAYSTACK_KEY,
  PAYSTACK_BASE_URL: `http://127.0.0.1:${PAYSTACK_PORT}`,
});

export const E2E_ADMIN = { email: "e2e.admin@dreytheplug.test", password: "E2eAdminPass1" };

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
process.env.MONGO_URI = replSet.getUri("dtp_e2e");

const { connectDB } = await import("../config/db.js");
const { createApp } = await import("../app.js");
const { seedCatalog, seedCheckout } = await import("./seed.js");
const { hashPassword } = await import("../modules/auth/auth.service.js");
const { UserModel } = await import("../modules/users/user.model.js");
const { SettingsModel } = await import("../modules/settings/settings.model.js");
const mongoose = (await import("mongoose")).default;

await connectDB(process.env.MONGO_URI);
await mongoose.connection.syncIndexes();
await seedCatalog();
await seedCheckout();
await SettingsModel.findOneAndUpdate(
  { key: "store" },
  {
    $set: {
      bankAccounts: [
        { bankName: "E2E Test Bank", accountName: "Dreytheplug E2E", accountNumber: "0123456789" },
      ],
      paymentMethods: ["bank_transfer", "paystack"],
    },
  },
  { upsert: true, setDefaultsOnInsert: true },
);
await UserModel.create({
  name: "E2E Admin",
  email: E2E_ADMIN.email,
  role: "admin",
  passwordHash: await hashPassword(E2E_ADMIN.password),
});

const { startFakePaystack } = await import("../dev/fake-paystack.js");
const paystack = await startFakePaystack({
  port: PAYSTACK_PORT,
  secretKey: PAYSTACK_KEY,
  webhookUrl: `http://localhost:${PORT}/api/v1/payments/paystack/webhook`,
});

const server = createApp().listen(Number(PORT), () => {
  console.warn(`E2E API ready on http://localhost:${PORT}`);
});

const stop = async () => {
  server.close();
  await paystack.close();
  await mongoose.disconnect();
  await replSet.stop();
  process.exit(0);
};
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
