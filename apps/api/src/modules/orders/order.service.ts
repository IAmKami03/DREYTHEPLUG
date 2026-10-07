import { randomInt, timingSafeEqual } from "node:crypto";
import mongoose, { type QueryFilter } from "mongoose";
import type { PlaceOrderInput, PlacedOrder } from "@dtp/shared";
import { env } from "../../config/env.js";
import { runInBackground } from "../../lib/background.js";
import { AppError, badRequest, conflict, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { randomToken, sha256 } from "../auth/tokens.js";
import { ProductModel } from "../catalog/product.model.js";
import { CartModel } from "../checkout/cart.model.js";
import { CouponModel } from "../checkout/coupon.model.js";
import { nextSequence } from "../checkout/counter.model.js";
import { priceCart } from "../checkout/pricing.js";
import { saveAddressFromCheckout } from "../account/account.service.js";
import { sendEmail } from "../email/mailer.js";
import {
  adminNewOrderEmail,
  adminProofUploadedEmail,
  adminStockShortfallEmail,
  orderCancelledEmail,
  orderReceivedEmail,
  paymentConfirmedEmail,
} from "../email/templates.js";
import { buildReceiptPdf } from "../receipts/receipt-pdf.js";
import type { Settings } from "../settings/settings.model.js";
import {
  bankAccountsOf,
  businessInfo,
  enabledPaymentMethods,
  getSettings,
} from "../settings/settings.service.js";

export { bankAccountsOf, businessInfo };
import { toOrder } from "./order.mapper.js";
import { type Order, type OrderDoc, OrderModel } from "./order.model.js";
import { releaseStock, reserveStock, type StockLine } from "./stock.js";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type PlaceOrder = DistributiveOmit<PlaceOrderInput, "items"> & {
  items: { productId: string; variantId: string; quantity: number }[];
};

/* ---------------- Helpers ---------------- */

// No 0/O or 1/I, so references are easy to read out over the phone.
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateReference(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `DTP-${s}`;
}

export const stockLines = (order: Pick<Order, "items">): StockLine[] =>
  order.items.map((l) => ({
    product: l.product,
    variant: l.variant,
    quantity: l.quantity,
    name: l.name,
    variantLabel: l.variantLabel ?? "",
  }));

/** Constant-time check of a guest's order access token. */
export function tokenMatches(token: string | undefined, hash: string | undefined): boolean {
  if (!token || !hash) return false;
  const a = Buffer.from(sha256(token), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------------- Place order ---------------- */

export async function placeOrder(input: PlaceOrder, userId?: string): Promise<PlacedOrder> {
  const settings = await getSettings();
  if (!enabledPaymentMethods(settings).includes(input.paymentMethod)) {
    throw badRequest("That payment method isn't available.", {
      paymentMethod: "Choose another payment method",
    });
  }

  const priced = await priceCart(
    input.items,
    {
      deliveryMethod: input.deliveryMethod,
      ...(input.deliveryZoneId ? { deliveryZoneId: input.deliveryZoneId } : {}),
      ...(input.couponCode ? { couponCode: input.couponCode } : {}),
    },
    settings,
  );
  const { quote } = priced;

  // Anything that changed since the customer looked must be re-confirmed.
  if (quote.issues.length > 0) {
    throw new AppError(409, "CART_CHANGED", quote.issues.map((i) => i.message).join(" "));
  }
  if (quote.lines.length === 0) throw badRequest("Your cart is empty.");
  if (quote.total !== input.expectedTotal) {
    throw new AppError(
      409,
      "PRICE_CHANGED",
      "Prices have changed since you started checking out. Please review your order.",
    );
  }

  const accessToken = randomToken(24);
  const isTransfer = input.paymentMethod === "bank_transfer";
  const now = new Date();
  const lines = priced.lines;

  const session = await mongoose.startSession();
  let order: OrderDoc | undefined;
  try {
    for (let attempt = 0; attempt < 3 && !order; attempt++) {
      try {
        await session.withTransaction(async () => {
          await reserveStock(
            lines.map((l) => ({
              product: l.product,
              variant: l.variant,
              quantity: l.quantity,
              name: l.name,
              variantLabel: l.variantLabel,
            })),
            session,
          );
          if (priced.coupon) {
            // Claim one use; fails if another order took the last one meanwhile.
            const claimed = await CouponModel.updateOne(
              {
                _id: priced.coupon._id,
                isActive: true,
                $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }],
              },
              { $inc: { usedCount: 1 } },
              { session },
            );
            if (claimed.modifiedCount !== 1)
              throw conflict("That discount code has just been used up.", {
                couponCode: "No longer available",
              });
          }
          const [created] = await OrderModel.create(
            [
              {
                reference: generateReference(),
                ...(userId ? { user: userId } : {}),
                customer: input.customer,
                items: lines.map((l) => ({
                  product: l.product,
                  variant: l.variant,
                  slug: l.slug,
                  name: l.name,
                  variantLabel: l.variantLabel,
                  sku: l.sku,
                  ...(l.image ? { image: l.image } : {}),
                  unitPrice: l.unitPrice,
                  quantity: l.quantity,
                  lineTotal: l.lineTotal,
                })),
                subtotal: quote.subtotal,
                discount: quote.discount,
                ...(priced.coupon
                  ? {
                      coupon: {
                        code: priced.coupon.code,
                        description: priced.coupon.description,
                        couponId: priced.coupon._id,
                      },
                    }
                  : {}),
                deliveryMethod: input.deliveryMethod,
                ...(priced.zone && input.deliveryMethod === "delivery"
                  ? {
                      deliveryZone: {
                        zoneId: priced.zone._id,
                        name: priced.zone.name,
                        eta: priced.zone.eta,
                      },
                    }
                  : {}),
                ...(input.deliveryMethod === "delivery" && input.address
                  ? { address: input.address }
                  : {}),
                deliveryFee: quote.deliveryFee,
                total: quote.total,
                currency: quote.currency,
                ...(input.notes ? { notes: input.notes } : {}),
                paymentMethod: input.paymentMethod,
                paymentStatus: "awaiting_payment",
                fulfilmentStatus: "pending",
                // Unpaid orders release their stock when the window passes.
                expiresAt: new Date(
                  now.getTime() +
                    (isTransfer
                      ? (settings.transferWindowHours ?? 24) * 3_600_000
                      : env.PAYSTACK_PAYMENT_WINDOW_MINUTES * 60_000),
                ),
                accessTokenHash: sha256(accessToken),
                history: [
                  { type: "placed", status: "awaiting_payment", message: "Order placed", at: now },
                ],
              },
            ],
            { session },
          );
          order = created;
        });
      } catch (err) {
        // A reference collision (1 in ~10^9) just retries with a new one.
        const dupRef =
          (err as { code?: number; keyPattern?: Record<string, unknown> }).code === 11000 &&
          "reference" in ((err as { keyPattern?: Record<string, unknown> }).keyPattern ?? {});
        if (!dupRef) throw err;
        order = undefined;
      }
    }
  } finally {
    await session.endSession();
  }
  if (!order)
    throw new AppError(500, "INTERNAL_ERROR", "Could not create your order. Please try again.");

  if (userId) {
    await CartModel.updateOne({ user: userId }, { $set: { items: [] } });
    if (input.deliveryMethod === "delivery" && input.saveAddress && input.address) {
      await saveAddressFromCheckout(userId, {
        ...input.address,
        fullName: input.customer.name,
        phone: input.customer.phone,
      }).catch((err: unknown) => logger.warn({ err }, "Could not save checkout address"));
    }
  }

  const placed = order;
  const business = businessInfo(settings);
  const bankAccounts = bankAccountsOf(settings);
  runInBackground("order-received-email", () =>
    sendEmail({
      to: { email: placed.customer.email, name: placed.customer.name },
      ...orderReceivedEmail({ order: placed, accessToken, bankAccounts, business }),
      tags: ["order-received"],
    }),
  );
  notifyAdmins(settings, adminNewOrderEmail({ order: placed, business }), "admin-new-order");

  return { order: toOrder(placed), accessToken, bankAccounts: isTransfer ? bankAccounts : [] };
}

export function notifyAdmins(
  settings: Settings,
  email: { subject: string; html: string; text: string },
  tag: string,
) {
  const to = (settings.orderAlertEmails ?? []).filter(Boolean).map((e) => ({ email: e }));
  if (to.length === 0) return;
  runInBackground(tag, () => sendEmail({ to, ...email, tags: [tag] }));
}

/* ---------------- Expiry ---------------- */

/**
 * Cancels unpaid bank-transfer orders whose payment window has passed and
 * returns their stock. Safe to run concurrently (each order is claimed with a
 * conditional update) and idempotent. Orders with an uploaded proof are left
 * for staff to review instead.
 */
export async function expireOverdueOrders(
  extra: QueryFilter<Order> = {},
  limit = 200,
): Promise<number> {
  const now = new Date();
  const candidates = await OrderModel.find(
    { paymentStatus: "awaiting_payment", expiresAt: { $lte: now }, ...extra },
    { _id: 1, paymentMethod: 1, reference: 1, paystack: 1 },
  ).limit(limit);
  let expired = 0;
  for (const candidate of candidates) {
    const { _id } = candidate;
    // A card order may have been paid with the webhook missed: ask Paystack first.
    if (candidate.paymentMethod === "paystack" && candidate.paystack?.attempts?.length) {
      const { reconcilePaystackOrder } = await import("../payments/paystack.service.js");
      if ((await reconcilePaystackOrder(candidate)) !== "unpaid") continue;
    }
    const order = await OrderModel.findOneAndUpdate(
      { _id, paymentStatus: "awaiting_payment", expiresAt: { $lte: now } },
      {
        $set: { paymentStatus: "expired", fulfilmentStatus: "cancelled" },
        $push: {
          history: {
            type: "payment",
            status: "expired",
            message: "Payment window passed; order cancelled",
            at: now,
          },
        },
      },
      { returnDocument: "after" },
    );
    if (!order) continue; // someone else got there first (or it was just paid)
    await returnReservedStock(order);
    expired++;
    const settings = await getSettings();
    runInBackground("order-expired-email", () =>
      sendEmail({
        to: { email: order.customer.email, name: order.customer.name },
        ...orderCancelledEmail({ order, reason: "expired", business: businessInfo(settings) }),
        tags: ["order-cancelled"],
      }),
    );
  }
  if (expired) logger.info({ expired }, "Expired unpaid orders");
  return expired;
}

/** Returns stock and the coupon use exactly once per order. */
export async function returnReservedStock(order: OrderDoc): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const claimed = await OrderModel.updateOne(
        { _id: order._id, stockReleased: false },
        { $set: { stockReleased: true } },
        { session },
      );
      if (claimed.modifiedCount !== 1) return;
      await releaseStock(stockLines(order), session);
      if (order.coupon?.couponId) {
        await CouponModel.updateOne(
          { _id: order.coupon.couponId, usedCount: { $gt: 0 } },
          { $inc: { usedCount: -1 } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
}

/* ---------------- Viewing ---------------- */

export interface Viewer {
  userId?: string;
  token?: string;
  isStaff?: boolean;
}

/** Loads an order the viewer is allowed to see, applying lazy expiry first. */
export async function getOrderForViewer(reference: string, viewer: Viewer): Promise<OrderDoc> {
  await expireOverdueOrders({ reference });
  const order = await OrderModel.findOne({ reference }).select("+accessTokenHash");
  // Same response whether it doesn't exist or isn't theirs: references can't be probed.
  const allowed =
    order &&
    (viewer.isStaff ||
      (viewer.userId && order.user?.toString() === viewer.userId) ||
      tokenMatches(viewer.token, order.accessTokenHash));
  if (!order || !allowed) throw notFound("Order not found");
  return order;
}

/* ---------------- Payment ---------------- */

/**
 * Marks an order paid exactly once (shared by bank-transfer confirmation and
 * the Paystack webhook). Assigns a receipt number and emails the PDF receipt.
 * A late payment on an expired order re-reserves stock if it's still there.
 */
export async function markOrderPaid(
  orderId: string,
  opts: {
    by: string;
    message: string;
    paystackRef?: string;
    paystack?: { transactionId: string; channel?: string };
    /**
     * Card money has already been taken, so a late payment is recorded even if
     * the items have sold out meanwhile (flagged for staff to refund or restock).
     */
    allowStockShortfall?: boolean;
  },
): Promise<OrderDoc> {
  const existing = await OrderModel.findById(orderId);
  if (!existing) throw notFound("Order not found");
  if (existing.paymentStatus === "paid") return existing;
  if (!["awaiting_payment", "proof_uploaded", "expired"].includes(existing.paymentStatus)) {
    throw conflict(
      `This order can't be marked paid (it is ${existing.paymentStatus.replace("_", " ")}).`,
    );
  }

  const now = new Date();
  // Set only by the call that actually changes the status, so concurrent
  // confirmations (double click, overlapping webhooks) send one receipt.
  let transitioned = false;
  const attempt = async (reserve: boolean): Promise<OrderDoc | null> => {
    const session = await mongoose.startSession();
    let paid: OrderDoc | null = null;
    try {
      await session.withTransaction(async () => {
        const fresh = await OrderModel.findById(orderId).session(session);
        if (!fresh) throw notFound("Order not found");
        if (fresh.paymentStatus === "paid") {
          paid = fresh;
          return;
        }
        const needsStock = fresh.paymentStatus === "expired" || fresh.stockReleased;
        if (needsStock && reserve) await reserveStock(stockLines(fresh), session);
        const shortfall = needsStock && !reserve;
        const year = now.getFullYear();
        const seq = await nextSequence(`receipt-${year}`, session);
        paid = await OrderModel.findOneAndUpdate(
          {
            _id: orderId,
            paymentStatus: { $in: ["awaiting_payment", "proof_uploaded", "expired"] },
          },
          {
            $set: {
              paymentStatus: "paid",
              paidAt: now,
              fulfilmentStatus: "processing",
              // With a shortfall nothing was reserved, so there's nothing to give back later.
              stockReleased: shortfall,
              ...(shortfall ? { stockShortfall: true } : {}),
              receipt: { number: `RCP-${year}-${String(seq).padStart(6, "0")}`, issuedAt: now },
              ...(opts.paystackRef ? { paystackRef: opts.paystackRef } : {}),
              ...(opts.paystack
                ? {
                    "paystack.transactionId": opts.paystack.transactionId,
                    ...(opts.paystack.channel ? { "paystack.channel": opts.paystack.channel } : {}),
                  }
                : {}),
            },
            $unset: { expiresAt: 1 },
            $push: {
              history: {
                $each: [
                  { type: "payment", status: "paid", message: opts.message, at: now, by: opts.by },
                  ...(shortfall
                    ? [
                        {
                          type: "note",
                          status: "note",
                          message:
                            "Paid after the payment window, but some items had sold out. Restock or refund this order.",
                          at: now,
                          by: "System",
                        },
                      ]
                    : []),
                ],
              },
            },
          },
          { returnDocument: "after", session },
        );
        if (!paid) throw conflict("This order was updated by someone else. Please refresh.");
        transitioned = true;
        for (const line of fresh.items) {
          await ProductModel.updateOne(
            { _id: line.product },
            { $inc: { salesCount: line.quantity } },
            { session },
          );
        }
      });
    } finally {
      await session.endSession();
    }
    return paid;
  };

  let paid: OrderDoc | null;
  try {
    paid = await attempt(true);
  } catch (err) {
    const outOfStock = err instanceof AppError && err.code === "OUT_OF_STOCK";
    if (!opts.allowStockShortfall || !outOfStock) throw err;
    paid = await attempt(false);
    const settings = await getSettings();
    if (paid && transitioned) {
      notifyAdmins(
        settings,
        adminStockShortfallEmail({ order: paid, business: businessInfo(settings) }),
        "admin-stock-shortfall",
      );
    }
  }

  const order = paid;
  if (!order) throw notFound("Order not found");
  if (transitioned) {
    const settings = await getSettings();
    const business = businessInfo(settings);
    runInBackground("payment-confirmed-email", async () => {
      const pdf = await buildReceiptPdf(order, business);
      await sendEmail({
        to: { email: order.customer.email, name: order.customer.name },
        ...paymentConfirmedEmail({ order, business }),
        attachments: [
          {
            name: `${order.receipt?.number ?? order.reference}.pdf`,
            content: pdf.toString("base64"),
          },
        ],
        tags: ["payment-confirmed"],
      });
    });
  }
  return order;
}

/* ---------------- Cancellation ---------------- */

/** Cancels an unpaid order (staff). Paid orders need a refund (Phase 4). */
export async function cancelUnpaidOrder(
  orderId: string,
  opts: { by: string; reason: string },
): Promise<OrderDoc> {
  const now = new Date();
  const order = await OrderModel.findOneAndUpdate(
    { _id: orderId, paymentStatus: { $in: ["awaiting_payment", "proof_uploaded"] } },
    {
      $set: { paymentStatus: "failed", fulfilmentStatus: "cancelled" },
      $unset: { expiresAt: 1 },
      $push: {
        history: {
          type: "fulfilment",
          status: "cancelled",
          message: opts.reason,
          at: now,
          by: opts.by,
        },
      },
    },
    { returnDocument: "after" },
  );
  if (!order) {
    const exists = await OrderModel.exists({ _id: orderId });
    if (!exists) throw notFound("Order not found");
    throw conflict("Only unpaid orders can be cancelled here. Paid orders need a refund.");
  }
  await returnReservedStock(order);
  const settings = await getSettings();
  runInBackground("order-cancelled-email", () =>
    sendEmail({
      to: { email: order.customer.email, name: order.customer.name },
      ...orderCancelledEmail({
        order,
        reason: "cancelled",
        note: opts.reason,
        business: businessInfo(settings),
      }),
      tags: ["order-cancelled"],
    }),
  );
  return order;
}

/* ---------------- Transfer proof ---------------- */

export async function attachTransferProof(
  order: OrderDoc,
  proof: { publicId: string; resourceType: string; format: string; contentType: string },
): Promise<OrderDoc> {
  const now = new Date();
  const updated = await OrderModel.findOneAndUpdate(
    {
      _id: order._id,
      paymentMethod: "bank_transfer",
      paymentStatus: { $in: ["awaiting_payment", "proof_uploaded"] },
    },
    {
      $set: { paymentStatus: "proof_uploaded", transferProof: { ...proof, uploadedAt: now } },
      $push: {
        history: {
          type: "payment",
          status: "proof_uploaded",
          message: "Proof of payment uploaded",
          at: now,
        },
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) throw conflict("This order isn't waiting for a bank transfer.");
  const settings = await getSettings();
  notifyAdmins(
    settings,
    adminProofUploadedEmail({ order: updated, business: businessInfo(settings) }),
    "admin-proof-uploaded",
  );
  return updated;
}

/** Customer-facing check before accepting an upload (expired/paid orders can't take one). */
export function assertAcceptsProof(order: OrderDoc): void {
  if (order.paymentMethod !== "bank_transfer")
    throw badRequest("This order isn't paid by bank transfer.");
  if (!["awaiting_payment", "proof_uploaded"].includes(order.paymentStatus)) {
    throw conflict(
      order.paymentStatus === "paid"
        ? "This order is already paid."
        : "This order is no longer awaiting payment. Please contact us if you've paid.",
    );
  }
}
