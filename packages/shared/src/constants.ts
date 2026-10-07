/**
 * Constants, labels and small helpers with no Zod dependency. Browser code that
 * runs on every page imports these from "@dtp/shared/core", so the schema
 * library only loads on pages with forms.
 */
import type { FulfilmentStatus, PaymentMethod, PaymentStatus } from "./enums.js";

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_SORTS = [
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "bestselling",
  "rating",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  relevance: "Best match",
  newest: "Newest",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
  bestselling: "Bestselling",
  rating: "Top rated",
};

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export const MAX_CART_LINES = 30;
export const MAX_LINE_QUANTITY = 10;

export const DELIVERY_METHODS = ["delivery", "pickup"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export const COUPON_TYPES = ["percent", "fixed"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const ORDER_REFERENCE_PATTERN = /^DTP-[A-Z0-9]{6}$/;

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

export const MAX_SAVED_ADDRESSES = 5;

export const MAX_WISHLIST_ITEMS = 100;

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

export const SALES_RANGES = ["7d", "30d", "90d", "12m"] as const;
export type SalesRange = (typeof SALES_RANGES)[number];

export const SALES_RANGE_LABELS: Record<SalesRange, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
};
