import type { Types } from "mongoose";
import {
  MAX_LINE_QUANTITY,
  type CartItem,
  type DeliveryMethod,
  type Quote,
  type QuoteIssue,
  type QuoteLine,
} from "@dtp/shared";
import { env } from "../../config/env.js";
import { formatPrice } from "../../lib/money.js";
import type { LeanProduct } from "../catalog/mappers.js";
import { ProductModel } from "../catalog/product.model.js";
import type { Settings } from "../settings/settings.model.js";
import { CouponModel, type CouponDoc } from "./coupon.model.js";
import { DeliveryZoneModel, type DeliveryZoneDoc } from "./delivery-zone.model.js";

export interface PricingOptions {
  deliveryMethod?: DeliveryMethod;
  deliveryZoneId?: string;
  couponCode?: string;
}

export interface PricedCart {
  quote: Quote;
  coupon: CouponDoc | null;
  zone: DeliveryZoneDoc | null;
  /** Lines with ObjectIds, for building the order. */
  lines: (QuoteLine & { product: Types.ObjectId; variant: Types.ObjectId })[];
}

/** Merges duplicate variant lines and caps quantities. */
export function normaliseItems(items: CartItem[]): CartItem[] {
  const byVariant = new Map<string, CartItem>();
  for (const item of items) {
    const existing = byVariant.get(item.variantId);
    if (existing)
      existing.quantity = Math.min(MAX_LINE_QUANTITY, existing.quantity + item.quantity);
    else byVariant.set(item.variantId, { ...item });
  }
  return [...byVariant.values()];
}

export function variantLabel(v: {
  storage?: string | null;
  ram?: string | null;
  colour?: string | null;
}): string {
  return [v.storage, v.ram, v.colour].filter(Boolean).join(" / ");
}

/** Discount for a coupon, or an explanation of why it can't be used. */
export function couponDiscount(
  coupon: Pick<
    CouponDoc,
    | "type"
    | "value"
    | "minSubtotal"
    | "maxDiscount"
    | "startsAt"
    | "endsAt"
    | "usageLimit"
    | "usedCount"
    | "isActive"
  >,
  subtotal: number,
  now = new Date(),
): { discount: number } | { error: string } {
  if (!coupon.isActive) return { error: "This code is no longer active." };
  if (coupon.startsAt && coupon.startsAt > now) return { error: "This code isn't active yet." };
  if (coupon.endsAt && coupon.endsAt < now) return { error: "This code has expired." };
  if (coupon.usageLimit != null && (coupon.usedCount ?? 0) >= coupon.usageLimit) {
    return { error: "This code has been fully used." };
  }
  if (subtotal < (coupon.minSubtotal ?? 0)) {
    return { error: `Spend at least ${formatPrice(coupon.minSubtotal!)} to use this code.` };
  }
  let discount =
    coupon.type === "percent" ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.type === "percent" && coupon.maxDiscount != null)
    discount = Math.min(discount, coupon.maxDiscount);
  return { discount: Math.min(discount, subtotal) };
}

/**
 * Prices a cart against live product data. The same function backs the cart
 * quote and order creation, so the customer always sees the real total.
 */
export async function priceCart(
  rawItems: CartItem[],
  options: PricingOptions,
  settings: Settings,
): Promise<PricedCart> {
  const items = normaliseItems(rawItems);
  const issues: QuoteIssue[] = [];
  const products = await ProductModel.find(
    { _id: { $in: items.map((i) => i.productId) }, status: "active" },
    { name: 1, slug: 1, images: { $slice: 1 }, variants: 1 },
  ).lean<LeanProduct[]>();
  const productById = new Map(products.map((p) => [p._id.toString(), p]));

  const lines: PricedCart["lines"] = [];
  for (const item of items) {
    const product = productById.get(item.productId);
    const variant = product?.variants.find(
      (v) => v._id.toString() === item.variantId && v.isActive,
    );
    if (!product || !variant) {
      issues.push({
        variantId: item.variantId,
        code: "UNAVAILABLE",
        message: "An item in your cart is no longer available.",
      });
      continue;
    }
    const available = Math.min(variant.stock, MAX_LINE_QUANTITY);
    const label = variantLabel(variant);
    if (available === 0) {
      issues.push({
        variantId: item.variantId,
        code: "OUT_OF_STOCK",
        message: `${product.name}${label ? ` (${label})` : ""} is out of stock.`,
      });
    } else if (item.quantity > available) {
      issues.push({
        variantId: item.variantId,
        code: "QUANTITY_REDUCED",
        message: `Only ${available} of ${product.name}${label ? ` (${label})` : ""} available.`,
      });
    }
    const quantity = Math.min(item.quantity, available);
    const unitPrice = variant.salePrice ?? variant.price;
    const image = product.images[0];
    lines.push({
      product: product._id as Types.ObjectId,
      variant: variant._id as Types.ObjectId,
      productId: item.productId,
      variantId: item.variantId,
      slug: product.slug,
      name: product.name,
      variantLabel: label,
      sku: variant.sku,
      ...(image?.url
        ? { image: { url: image.url, ...(image.publicId ? { publicId: image.publicId } : {}) } }
        : {}),
      unitPrice,
      ...(variant.salePrice != null ? { compareAtPrice: variant.price } : {}),
      quantity,
      available,
      lineTotal: unitPrice * quantity,
    });
  }

  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);

  let discount = 0;
  let coupon: CouponDoc | null = null;
  if (options.couponCode) {
    coupon = await CouponModel.findOne({ code: options.couponCode });
    if (!coupon) {
      issues.push({ code: "COUPON", message: "That code isn't valid." });
    } else {
      const result = couponDiscount(coupon, subtotal);
      if ("error" in result) {
        issues.push({ code: "COUPON", message: result.error });
        coupon = null;
      } else {
        discount = result.discount;
      }
    }
  }

  let deliveryFee = 0;
  let zone: DeliveryZoneDoc | null = null;
  if (options.deliveryMethod === "pickup") {
    if (!settings.pickup?.enabled)
      issues.push({ code: "ZONE", message: "In-store pickup isn't available right now." });
  } else if (options.deliveryZoneId) {
    zone = await DeliveryZoneModel.findOne({ _id: options.deliveryZoneId, isActive: true });
    if (!zone) issues.push({ code: "ZONE", message: "Please choose a delivery area." });
    else deliveryFee = zone.fee;
  }

  const threshold = settings.freeDeliveryThreshold ?? undefined;
  const afterDiscount = subtotal - discount;
  let freeDeliveryRemaining: number | undefined;
  if (threshold != null && options.deliveryMethod !== "pickup") {
    if (afterDiscount >= threshold) deliveryFee = 0;
    else freeDeliveryRemaining = threshold - afterDiscount;
  }

  return {
    quote: {
      lines: lines.map(({ product: _p, variant: _v, ...l }) => l),
      subtotal,
      discount,
      ...(coupon ? { coupon: { code: coupon.code, description: coupon.description ?? "" } } : {}),
      deliveryFee,
      ...(freeDeliveryRemaining !== undefined ? { freeDeliveryRemaining } : {}),
      total: afterDiscount + deliveryFee,
      currency: env.CURRENCY,
      issues,
    },
    coupon,
    zone,
    lines,
  };
}
