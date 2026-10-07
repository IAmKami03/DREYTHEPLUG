import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const booleanFlag = z
  .enum(["true", "false", ""])
  .optional()
  .transform((v) => (v === "true" ? true : v === "false" ? false : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  MONGO_URI: optionalString,

  CLIENT_URL: z
    .string()
    .min(1)
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim().replace(/\/$/, ""))
        .filter(Boolean),
    ),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  COOKIE_SECURE: booleanFlag,
  COOKIE_DOMAIN: optionalString,

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  CHECKOUT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),

  CURRENCY: z.string().length(3).default("NGN"),
  CURRENCY_LOCALE: z.string().default("en-NG"),
  // Used for dates in emails/receipts and for daily sales figures.
  STORE_TIMEZONE: z
    .string()
    .default("Africa/Lagos")
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "STORE_TIMEZONE must be an IANA time zone, e.g. Africa/Lagos"),

  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  CLOUDINARY_UPLOAD_FOLDER: z.string().default("dreytheplug"),

  // "atlas" uses MongoDB Atlas Search; "text" uses the built-in text index (local dev).
  SEARCH_MODE: z.enum(["atlas", "text"]).default("text"),
  ATLAS_SEARCH_INDEX: z.string().default("products"),

  // Paystack stays off until Phase 5 is complete and this is set to true.
  PAYSTACK_ENABLED: booleanFlag.transform((v) => v ?? false),

  // Shared secret for scheduled jobs (order expiry). Sent as the x-jobs-secret header.
  JOBS_SECRET: optionalString.pipe(
    z.string().min(24, "JOBS_SECRET must be at least 24 characters").optional(),
  ),

  BREVO_API_KEY: optionalString,
  EMAIL_FROM_ADDRESS: z.email().default("orders@example.com"),
  EMAIL_FROM_NAME: z.string().default("Dreytheplug"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
  console.error(`Invalid environment configuration:\n${problems.join("\n")}`);
  process.exit(1);
}

const data = parsed.data;

export const env = {
  ...data,
  isProduction: data.NODE_ENV === "production",
  isTest: data.NODE_ENV === "test",
  cookieSecure: data.COOKIE_SECURE ?? data.NODE_ENV === "production",
  /** First CLIENT_URL entry is the canonical storefront URL used in emails. */
  clientUrl: data.CLIENT_URL[0] as string,
};

export type Env = typeof env;
