import { z } from "zod";
import { emailSchema } from "./auth.js";
import type { DeliveryMethod } from "./checkout.js";
import {
  PAYMENT_METHODS,
  ROLES,
  type FulfilmentStatus,
  type PaymentMethod,
  type PaymentStatus,
  type Role,
} from "./enums.js";
import type { MinorUnits } from "./money.js";

/* ---------------- Fulfilment ---------------- */

/**
 * Fulfilment steps staff can take next. Only paid orders move:
 * delivery: processing → shipped → delivered; pickup: processing → ready → collected.
 * Handing over in person (processing → delivered) is allowed for both.
 */
export function nextFulfilmentSteps(order: {
  deliveryMethod: DeliveryMethod;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
}): FulfilmentStatus[] {
  if (order.paymentStatus !== "paid") return [];
  const pickup = order.deliveryMethod === "pickup";
  switch (order.fulfilmentStatus) {
    case "processing":
      return pickup ? ["ready_for_pickup", "delivered"] : ["shipped", "delivered"];
    case "shipped":
    case "ready_for_pickup":
      return ["delivered"];
    default:
      return [];
  }
}

/** "Delivered" reads as "Collected" for pickup orders. */
export function fulfilmentLabel(status: FulfilmentStatus, deliveryMethod: DeliveryMethod): string {
  if (status === "delivered" && deliveryMethod === "pickup") return "Collected";
  return {
    pending: "Pending",
    processing: "Processing",
    ready_for_pickup: "Ready for pickup",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  }[status];
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const fulfilmentUpdateSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("shipped"),
    carrier: z
      .string({ error: "Enter the courier or rider" })
      .trim()
      .min(2, "Enter the courier or rider")
      .max(80),
    trackingNumber: optionalText(80),
    trackingUrl: z
      .union([
        z.literal(""),
        z.url({ protocol: /^https?$/, error: "Enter a full link, starting https://" }).max(500),
      ])
      .optional()
      .transform((v) => (v ? v : undefined)),
  }),
  z.object({ status: z.literal("ready_for_pickup") }),
  z.object({ status: z.literal("delivered") }),
]);
export type FulfilmentUpdate = z.input<typeof fulfilmentUpdateSchema>;

export const refundSchema = z.object({
  reason: z
    .string({ error: "Give a reason" })
    .trim()
    .min(3, "Give a reason (sent to the customer)")
    .max(300),
  /** Put the items back into stock (not for faulty returns). */
  restock: z.boolean().default(true),
  /** Bank transfer reference for the money sent back, kept internally. */
  reference: optionalText(80),
});
export type RefundInput = z.input<typeof refundSchema>;

export const orderNoteSchema = z.object({
  message: z.string({ error: "Write a note" }).trim().min(1, "Write a note").max(500),
});

/* ---------------- Settings ---------------- */

export const bankAccountSchema = z.object({
  bankName: z.string({ error: "Enter the bank" }).trim().min(2, "Enter the bank").max(60),
  accountName: z
    .string({ error: "Enter the account name" })
    .trim()
    .min(2, "Enter the account name")
    .max(80),
  accountNumber: z
    .string({ error: "Enter the account number" })
    .trim()
    .regex(/^\d{10}$/, "Nigerian (NUBAN) account numbers have 10 digits"),
});

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `Enter ${label}` })
    .trim()
    .min(2, `Enter ${label}`)
    .max(max);

export const storeSettingsSchema = z.object({
  business: z.object({
    name: requiredText("the business name", 80),
    address: requiredText("the address", 200),
    phone: requiredText("a phone number", 30),
    email: emailSchema,
    whatsapp: z
      .string({ error: "Enter the WhatsApp number" })
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .pipe(z.string().regex(/^\d{10,15}$/, "Use the international format, e.g. 2348012345678")),
  }),
  bankAccounts: z
    .array(bankAccountSchema)
    .min(1, "Add at least one bank account")
    .max(3, "Up to 3 bank accounts"),
  paymentMethods: z
    .array(z.enum(PAYMENT_METHODS))
    .min(1, "Turn on at least one payment method")
    .transform((m) => [...new Set(m)]),
  transferWindowHours: z
    .number({ error: "Enter the number of hours" })
    .int()
    .min(1, "At least 1 hour")
    .max(168, "At most 168 hours (7 days)"),
  /** Orders at or above this subtotal get free delivery. Null turns it off. */
  freeDeliveryThreshold: z.number().int().min(0).nullable(),
  pickup: z.object({
    enabled: z.boolean(),
    address: z.string().trim().max(200),
    hours: z.string().trim().max(100),
  }),
  orderAlertEmails: z
    .array(emailSchema)
    .max(10, "Up to 10 addresses")
    .transform((e) => [...new Set(e)]),
});
export type StoreSettingsInput = z.input<typeof storeSettingsSchema>;
export type StoreSettingsParsed = z.output<typeof storeSettingsSchema>;

export interface StoreSettings extends StoreSettingsParsed {
  /** False until Paystack keys and PAYSTACK_ENABLED are set on the server. */
  paystackAvailable: boolean;
  /** True while the server uses an sk_test_ key (no real money moves). */
  paystackTestMode: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

/* ---------------- Customers ---------------- */

export const adminCustomerQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(["all", "registered", "guest"]).default("all"),
  sort: z.enum(["recent", "spent", "orders"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminCustomerQuery = z.output<typeof adminCustomerQuerySchema>;

/** A person who has an account, has ordered as a guest, or both (matched by email). */
export interface AdminCustomer {
  email: string;
  name: string;
  phone?: string;
  userId?: string;
  role?: Role;
  registeredAt?: string;
  orders: number;
  paidOrders: number;
  totalSpent: MinorUnits;
  lastOrderAt?: string;
}

export const roleUpdateSchema = z.object({ role: z.enum(ROLES) });

/* ---------------- Sales overview ---------------- */

export const SALES_RANGES = ["7d", "30d", "90d", "12m"] as const;
export type SalesRange = (typeof SALES_RANGES)[number];

export const SALES_RANGE_LABELS: Record<SalesRange, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
};

export const salesQuerySchema = z.object({ range: z.enum(SALES_RANGES).default("30d") });

export interface SalesPoint {
  /** Local bucket start: YYYY-MM-DD (days, weeks) or YYYY-MM (months). */
  key: string;
  revenue: MinorUnits;
  orders: number;
}

export interface SalesOverview {
  range: SalesRange;
  from: string;
  to: string;
  bucket: "day" | "week" | "month";
  currency: string;
  /** Paid (and not refunded) orders, by payment date. */
  revenue: MinorUnits;
  orders: number;
  averageOrderValue: MinorUnits;
  refunds: { count: number; amount: MinorUnits };
  previous: { revenue: MinorUnits; orders: number };
  series: SalesPoint[];
  topProducts: {
    productId: string;
    name: string;
    slug: string;
    quantity: number;
    revenue: MinorUnits;
  }[];
  paymentMethods: { method: PaymentMethod; orders: number; revenue: MinorUnits }[];
  /** Current workload, not limited to the range. */
  attention: {
    awaitingPayment: number;
    proofUploaded: number;
    toFulfil: number;
    inTransit: number;
  };
}
