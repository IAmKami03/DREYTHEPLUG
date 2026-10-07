export const ROLES = ["customer", "staff", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** Roles allowed into the admin dashboard. */
export const ADMIN_ROLES = ["staff", "admin"] as const satisfies readonly Role[];

export const PRODUCT_CONDITIONS = ["new", "uk_used", "us_used", "refurbished"] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];

export const PRODUCT_CONDITION_LABELS: Record<ProductCondition, string> = {
  new: "New",
  uk_used: "UK-used",
  us_used: "US-used",
  refurbished: "Refurbished",
};

export const PAYMENT_METHODS = ["bank_transfer", "paystack"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  "awaiting_payment",
  "proof_uploaded",
  "paid",
  "failed",
  "expired",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FULFILMENT_STATUSES = [
  "pending",
  "processing",
  "ready_for_pickup",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];
