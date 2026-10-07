import { z } from "zod";
import { emailSchema } from "./auth.js";
import { objectIdSchema, type ProductImage } from "./catalog.js";
import {
  FULFILMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type FulfilmentStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "./enums.js";
import type { MinorUnits } from "./money.js";

export const MAX_CART_LINES = 30;
export const MAX_LINE_QUANTITY = 10;

/* ---------------- Cart ---------------- */

export const cartItemSchema = z.object({
  productId: objectIdSchema,
  variantId: objectIdSchema,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const cartItemsSchema = z.array(cartItemSchema).max(MAX_CART_LINES);

/** Coupon code as typed by a customer: case-insensitive, no spaces. */
export const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3)
  .max(30)
  .regex(/^[A-Z0-9_-]+$/, "Codes use letters, numbers, dashes or underscores");

export const DELIVERY_METHODS = ["delivery", "pickup"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export const quoteRequestSchema = z.object({
  items: cartItemsSchema,
  deliveryMethod: z.enum(DELIVERY_METHODS).optional(),
  deliveryZoneId: objectIdSchema.optional(),
  couponCode: couponCodeSchema.optional(),
});
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

export interface QuoteLine {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantLabel: string;
  sku: string;
  image?: ProductImage;
  unitPrice: MinorUnits;
  /** Regular price when the line is on sale. */
  compareAtPrice?: MinorUnits;
  quantity: number;
  /** What's actually orderable right now (may be lower than requested). */
  available: number;
  lineTotal: MinorUnits;
}

export interface QuoteIssue {
  variantId?: string;
  code: "UNAVAILABLE" | "OUT_OF_STOCK" | "QUANTITY_REDUCED" | "PRICE_CHANGED" | "COUPON" | "ZONE";
  message: string;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: MinorUnits;
  discount: MinorUnits;
  coupon?: { code: string; description: string };
  deliveryFee: MinorUnits;
  /** Remaining spend to unlock free delivery, when a threshold is set. */
  freeDeliveryRemaining?: MinorUnits;
  total: MinorUnits;
  currency: string;
  issues: QuoteIssue[];
}

/* ---------------- Delivery zones & coupons ---------------- */

export const deliveryZoneInputSchema = z.object({
  name: z.string({ error: "Enter a name" }).trim().min(2, "Enter a name").max(60),
  description: z.string().trim().max(200).default(""),
  fee: z.number({ error: "Enter a fee" }).int().min(0).max(100_000_000),
  eta: z.string().trim().max(60).default(""),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});
export type DeliveryZoneInput = z.input<typeof deliveryZoneInputSchema>;

export interface DeliveryZone {
  id: string;
  name: string;
  description: string;
  fee: MinorUnits;
  eta: string;
  sortOrder: number;
  isActive: boolean;
}

export const COUPON_TYPES = ["percent", "fixed"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const couponInputSchema = z
  .object({
    code: couponCodeSchema,
    description: z.string().trim().max(120).default(""),
    type: z.enum(COUPON_TYPES),
    /** Percent (1–100) or a fixed amount in minor units. */
    value: z.number({ error: "Enter a value" }).int().min(1),
    minSubtotal: z.number().int().min(0).default(0),
    /** Cap for percentage coupons, in minor units. */
    maxDiscount: z.number().int().min(1).optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
    usageLimit: z.number().int().min(1).optional(),
    isActive: z.boolean().default(true),
  })
  .refine((c) => c.type !== "percent" || c.value <= 100, {
    path: ["value"],
    message: "A percentage can't be more than 100",
  })
  .refine((c) => !c.startsAt || !c.endsAt || c.endsAt > c.startsAt, {
    path: ["endsAt"],
    message: "End date must be after the start date",
  });
export type CouponInput = z.input<typeof couponInputSchema>;
export type CouponInputParsed = z.output<typeof couponInputSchema>;

export interface Coupon {
  id: string;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  minSubtotal: MinorUnits;
  maxDiscount?: MinorUnits;
  startsAt?: string;
  endsAt?: string;
  usageLimit?: number;
  usedCount: number;
  isActive: boolean;
}

/* ---------------- Checkout settings ---------------- */

export interface BankAccount {
  bankName: string;
  accountName: string;
  accountNumber: string;
}

/** What the storefront needs before an order exists (no bank details). */
export interface CheckoutSettings {
  currency: string;
  paymentMethods: PaymentMethod[];
  transferWindowHours: number;
  freeDeliveryThreshold?: MinorUnits;
  pickup: { enabled: boolean; address: string; hours: string };
  zones: DeliveryZone[];
}

/* ---------------- Orders ---------------- */

export const phoneSchema = z
  .string({ error: "Enter your phone number" })
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number");

export const addressSchema = z.object(
  {
    line1: z
      .string({ error: "Enter your street address" })
      .trim()
      .min(3, "Enter your street address")
      .max(120),
    line2: z.string().trim().max(120).optional(),
    city: z
      .string({ error: "Enter your city or area" })
      .trim()
      .min(2, "Enter your city or area")
      .max(60),
    state: z.string({ error: "Enter your state" }).trim().min(2, "Enter your state").max(60),
    landmark: z.string().trim().max(120).optional(),
  },
  { error: "Enter your delivery address" },
);
export type Address = z.infer<typeof addressSchema>;

const orderBase = z.object({
  items: cartItemsSchema.min(1, "Your cart is empty"),
  customer: z.object({
    name: z.string({ error: "Enter your name" }).trim().min(2, "Enter your name").max(80),
    email: emailSchema,
    phone: phoneSchema,
  }),
  couponCode: couponCodeSchema.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  notes: z.string().trim().max(500).optional(),
  /** Lets the customer confirm they saw the final total (guards against silent price changes). */
  expectedTotal: z.number().int().min(0),
});

/**
 * A union on deliveryMethod (not a refinement) so that "choose a delivery
 * area" is reported together with every other field error, not only after
 * the rest of the form is valid.
 */
export const placeOrderSchema = z.discriminatedUnion("deliveryMethod", [
  orderBase.extend({
    deliveryMethod: z.literal("delivery"),
    deliveryZoneId: z.string({ error: "Choose a delivery area" }).pipe(objectIdSchema),
    address: addressSchema,
    /** Signed-in customers can keep the address for next time. */
    saveAddress: z.boolean().optional(),
  }),
  orderBase.extend({
    deliveryMethod: z.literal("pickup"),
    deliveryZoneId: z.undefined().optional(),
    address: z.undefined().optional(),
  }),
]);
export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

export interface OrderLine {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantLabel: string;
  sku: string;
  image?: ProductImage;
  unitPrice: MinorUnits;
  quantity: number;
  lineTotal: MinorUnits;
}

export interface OrderEvent {
  type: "placed" | "payment" | "fulfilment" | "note";
  status: string;
  message: string;
  at: string;
  by?: string;
}

export interface Order {
  id: string;
  reference: string;
  createdAt: string;
  customer: { name: string; email: string; phone: string };
  items: OrderLine[];
  subtotal: MinorUnits;
  discount: MinorUnits;
  coupon?: { code: string; description: string };
  deliveryMethod: DeliveryMethod;
  deliveryZone?: { name: string; eta: string };
  address?: Address;
  deliveryFee: MinorUnits;
  total: MinorUnits;
  currency: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  expiresAt?: string;
  paidAt?: string;
  receiptNumber?: string;
  hasTransferProof: boolean;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
  shippedAt?: string;
  deliveredAt?: string;
  refund?: {
    amount: MinorUnits;
    reason: string;
    at: string;
    /** Card refunds take a few days: pending until Paystack confirms. */
    status: "pending" | "processed" | "failed";
  };
  notes?: string;
  history: OrderEvent[];
}

/** Returned once, right after placing an order. */
export interface PlacedOrder {
  order: Order;
  /** Secret for guests to view/upload proof without an account. */
  accessToken: string;
  bankAccounts: BankAccount[];
}

export interface OrderView {
  order: Order;
  /** Present while a bank transfer is awaited. */
  bankAccounts?: BankAccount[];
  /** Card orders: whether "Pay now" can start a Paystack payment. */
  cardPaymentAvailable?: boolean;
}

export interface AdminOrder extends Order {
  transferProof?: { uploadedAt: string; contentType: string };
  userId?: string;
  refund?: Order["refund"] & { reference?: string; by?: string; restocked: boolean };
  paystack?: { reference?: string; transactionId?: string; channel?: string; attempts: number };
  /** Paid by card after its window, when items had sold out: restock or refund. */
  stockShortfall?: boolean;
}

export const adminOrderQuerySchema = z.object({
  q: z.string().trim().max(254).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  fulfilmentStatus: z.enum(FULFILMENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminOrderQuery = z.output<typeof adminOrderQuerySchema>;

export const ORDER_REFERENCE_PATTERN = /^DTP-[A-Z0-9]{6}$/;
export const orderReferenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ORDER_REFERENCE_PATTERN, "Order references look like DTP-24A7K9");

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_payment: "Awaiting payment",
  proof_uploaded: "Proof received",
  paid: "Paid",
  failed: "Failed",
  expired: "Expired",
  refunded: "Refunded",
};

export const FULFILMENT_STATUS_LABELS: Record<FulfilmentStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  ready_for_pickup: "Ready for pickup",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  paystack: "Card, bank or USSD (Paystack)",
};
