import mongoose from "mongoose";
import {
  fulfilmentLabel,
  nextFulfilmentSteps,
  type fulfilmentUpdateSchema,
  type refundSchema,
} from "@dtp/shared";
import type { z } from "zod";
import { env } from "../../config/env.js";
import { runInBackground } from "../../lib/background.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { ProductModel } from "../catalog/product.model.js";
import { sendEmail } from "../email/mailer.js";
import { createRefund } from "../payments/paystack.client.js";
import {
  orderDeliveredEmail,
  orderRefundedEmail,
  orderShippedEmail,
  readyForPickupEmail,
} from "../email/templates.js";
import { businessInfo, getSettings } from "../settings/settings.service.js";
import { type OrderDoc, OrderModel } from "./order.model.js";
import { expireOverdueOrders, stockLines } from "./order.service.js";
import { releaseStock } from "./stock.js";

type FulfilmentUpdate = z.output<typeof fulfilmentUpdateSchema>;
type Refund = z.output<typeof refundSchema>;

const notFoundMessage = "We couldn't find an order with that reference and email address.";

/* ---------------- Fulfilment ---------------- */

/**
 * Moves a paid order to its next fulfilment step and tells the customer.
 * The update is conditional on the status we checked, so two staff members
 * clicking at once can't both send "shipped" emails.
 */
export async function updateFulfilment(
  orderId: string,
  input: FulfilmentUpdate,
  by: string,
): Promise<OrderDoc> {
  const order = await OrderModel.findById(orderId);
  if (!order) throw notFound("Order not found");
  const allowed = nextFulfilmentSteps(order);
  if (!allowed.includes(input.status)) {
    throw conflict(
      order.paymentStatus !== "paid"
        ? "Confirm payment before fulfilling this order."
        : `This order can't go from ${fulfilmentLabel(order.fulfilmentStatus, order.deliveryMethod).toLowerCase()} to ${fulfilmentLabel(input.status, order.deliveryMethod).toLowerCase()}.`,
    );
  }

  const now = new Date();
  let message: string;
  const set: Record<string, unknown> = { fulfilmentStatus: input.status };
  if (input.status === "shipped") {
    set.carrier = input.carrier;
    set.shippedAt = now;
    if (input.trackingNumber) set.trackingNumber = input.trackingNumber;
    if (input.trackingUrl) set.trackingUrl = input.trackingUrl;
    message = `Shipped with ${input.carrier}${input.trackingNumber ? ` (tracking ${input.trackingNumber})` : ""}`;
  } else if (input.status === "ready_for_pickup") {
    message = "Ready for pickup";
  } else {
    set.deliveredAt = now;
    message = order.deliveryMethod === "pickup" ? "Collected from the store" : "Delivered";
  }

  const updated = await OrderModel.findOneAndUpdate(
    { _id: order._id, paymentStatus: "paid", fulfilmentStatus: order.fulfilmentStatus },
    {
      $set: set,
      $push: { history: { type: "fulfilment", status: input.status, message, at: now, by } },
    },
    { returnDocument: "after" },
  );
  if (!updated) throw conflict("This order was updated by someone else. Please refresh.");

  const settings = await getSettings();
  const business = businessInfo(settings);
  const email =
    input.status === "shipped"
      ? orderShippedEmail({ order: updated, business })
      : input.status === "ready_for_pickup"
        ? readyForPickupEmail({
            order: updated,
            business,
            pickup: {
              address: settings.pickup?.address ?? business.address,
              hours: settings.pickup?.hours ?? "",
            },
          })
        : orderDeliveredEmail({ order: updated, business });
  runInBackground(`order-${input.status}-email`, () =>
    sendEmail({
      to: { email: updated.customer.email, name: updated.customer.name },
      ...email,
      tags: [`order-${input.status.replaceAll("_", "-")}`],
    }),
  );
  return updated;
}

/* ---------------- Refunds ---------------- */

/**
 * Records a full refund of a paid order (cancelling it if it hasn't been
 * delivered), optionally puts the items back into stock, and reverses the
 * sales count. Bank transfers are paid back manually and recorded here; card
 * payments are refunded through Paystack.
 */
export async function refundOrder(orderId: string, input: Refund, by: string): Promise<OrderDoc> {
  const existing = await OrderModel.findById(orderId);
  if (!existing) throw notFound("Order not found");
  if (existing.paymentStatus !== "paid") throw conflict("Only paid orders can be refunded.");
  // Card payments are refunded through Paystack first; only then is the order updated
  // (if that update failed, Paystack's refund webhook would still mark it refunded).
  let provider: { id: string; status: string } | undefined;
  if (existing.paymentMethod === "paystack") {
    if (!existing.paystackRef) throw badRequest("This order has no Paystack payment to refund.");
    if (!env.PAYSTACK_SECRET_KEY) {
      throw badRequest("Paystack isn't configured, so this card payment can't be refunded here.");
    }
    provider = await createRefund({
      transaction: existing.paystackRef,
      amount: existing.total,
      customerNote: input.reason,
      merchantNote: `Refund of ${existing.reference} by ${by}`,
    });
  }

  const now = new Date();
  const restock = input.restock && !existing.stockReleased;
  const session = await mongoose.startSession();
  let refunded: OrderDoc | null = null;
  try {
    await session.withTransaction(async () => {
      refunded = await OrderModel.findOneAndUpdate(
        { _id: existing._id, paymentStatus: "paid" },
        {
          $set: {
            paymentStatus: "refunded",
            refund: {
              amount: existing.total,
              reason: input.reason,
              ...(input.reference ? { reference: input.reference } : {}),
              at: now,
              by,
              restocked: restock,
              status: provider
                ? provider.status === "processed"
                  ? "processed"
                  : "pending"
                : "processed",
              ...(provider ? { providerId: provider.id } : {}),
            },
            ...(existing.fulfilmentStatus !== "delivered" ? { fulfilmentStatus: "cancelled" } : {}),
            ...(restock ? { stockReleased: true } : {}),
          },
          $push: {
            history: {
              type: "payment",
              status: "refunded",
              message: `Refunded: ${input.reason}`,
              at: now,
              by,
            },
          },
        },
        { returnDocument: "after", session },
      );
      if (!refunded) throw conflict("This order was updated by someone else. Please refresh.");
      if (restock) await releaseStock(stockLines(existing), session);
      for (const line of existing.items) {
        await ProductModel.updateOne(
          { _id: line.product, salesCount: { $gte: line.quantity } },
          { $inc: { salesCount: -line.quantity } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }

  const order = refunded as OrderDoc | null;
  if (!order) throw notFound("Order not found");
  const settings = await getSettings();
  runInBackground("order-refunded-email", () =>
    sendEmail({
      to: { email: order.customer.email, name: order.customer.name },
      ...orderRefundedEmail({ order, business: businessInfo(settings) }),
      tags: ["order-refunded"],
    }),
  );
  return order;
}

/* ---------------- Notes ---------------- */

/** Internal staff note; never shown to the customer. */
export async function addOrderNote(orderId: string, message: string, by: string) {
  const order = await OrderModel.findByIdAndUpdate(
    orderId,
    { $push: { history: { type: "note", status: "note", message, at: new Date(), by } } },
    { returnDocument: "after" },
  );
  if (!order) throw notFound("Order not found");
  return order;
}

/* ---------------- Tracking ---------------- */

/** Guest tracking by reference + email. The same error whether the order or the email is wrong. */
export async function trackOrder(reference: string, email: string): Promise<OrderDoc> {
  await expireOverdueOrders({ reference });
  const order = await OrderModel.findOne({ reference });
  if (!order || order.customer.email !== email) throw notFound(notFoundMessage);
  return order;
}
