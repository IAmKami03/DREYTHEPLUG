import { randomInt } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError, badRequest, conflict, unauthorized } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { adminPaymentProblemEmail } from "../email/templates.js";
import { type Order, type OrderDoc, OrderModel } from "../orders/order.model.js";
import { markOrderPaid, notifyAdmins } from "../orders/order.service.js";
import { businessInfo, getSettings } from "../settings/settings.service.js";
import { PaymentEventModel } from "./payment-event.model.js";
import {
  initializeTransaction,
  signatureIsValid,
  verifyTransaction,
  type VerifiedTransaction,
} from "./paystack.client.js";

const MAX_ATTEMPTS = 10;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Paystack references allow only letters, digits, "-", "." and "=". */
function attemptReference(orderReference: string): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${orderReference}-${s}`;
}

async function alertAdmins(reference: string, problem: string, orderId?: string) {
  logger.error({ reference, orderId, problem }, "Paystack payment needs attention");
  const settings = await getSettings();
  notifyAdmins(
    settings,
    adminPaymentProblemEmail({
      reference,
      ...(orderId ? { orderId } : {}),
      problem,
      business: businessInfo(settings),
    }),
    "admin-payment-problem",
  );
}

async function addNote(order: OrderDoc, message: string) {
  await OrderModel.updateOne(
    { _id: order._id },
    {
      $push: {
        history: { type: "note", status: "note", message, at: new Date(), by: "Paystack" },
      },
    },
  );
}

/* ---------------- Starting a payment ---------------- */

/**
 * Creates a Paystack transaction for an unpaid card order and returns the
 * hosted checkout URL. Each call is a new attempt with its own reference.
 */
export async function startPaystackPayment(order: OrderDoc): Promise<{ authorizationUrl: string }> {
  if (!env.paystackReady) {
    throw new AppError(503, "PAYSTACK_DISABLED", "Card payments aren't available right now.");
  }
  if (order.paymentMethod !== "paystack") throw badRequest("This order isn't paid by card.");
  if (order.paymentStatus !== "awaiting_payment") {
    throw conflict(
      order.paymentStatus === "paid"
        ? "This order is already paid."
        : "This order is no longer waiting for payment.",
    );
  }

  const reference = attemptReference(order.reference);
  const claimed = await OrderModel.updateOne(
    {
      _id: order._id,
      paymentStatus: "awaiting_payment",
      $expr: { $lt: [{ $size: { $ifNull: ["$paystack.attempts", []] } }, MAX_ATTEMPTS] },
    },
    { $push: { "paystack.attempts": { reference, createdAt: new Date() } } },
  );
  if (claimed.matchedCount === 0) {
    throw conflict("Too many payment attempts for this order. Please contact us.");
  }

  const returnUrl = `${env.clientUrl}/order/${encodeURIComponent(order.reference)}`;
  const { authorizationUrl } = await initializeTransaction({
    email: order.customer.email,
    amount: order.total,
    currency: order.currency,
    reference,
    callbackUrl: `${returnUrl}?paystack=return`,
    // cancel_action is where Paystack's "Cancel payment" sends the customer.
    metadata: {
      orderId: order._id.toString(),
      orderReference: order.reference,
      cancel_action: returnUrl,
    },
  });
  return { authorizationUrl };
}

/* ---------------- Confirming a payment ---------------- */

export type ConfirmOutcome =
  | "paid"
  | "already_paid"
  | "unknown_reference"
  | "not_successful"
  | "amount_mismatch"
  | "paid_twice"
  | "paid_after_cancel";

/**
 * Marks an order paid for a Paystack reference, but only after asking
 * Paystack's verify API (never trusting the webhook body or the browser),
 * and only if the amount and currency match the order exactly.
 */
export async function confirmPaystackReference(reference: string): Promise<ConfirmOutcome> {
  const order = await OrderModel.findOne({ "paystack.attempts.reference": reference });
  if (!order) return "unknown_reference";
  if (order.paymentStatus === "paid" && order.paystackRef === reference) return "already_paid";

  const tx: VerifiedTransaction = await verifyTransaction(reference);
  if (tx.status !== "success" || tx.reference !== reference) return "not_successful";

  if (tx.amount !== order.total || tx.currency !== order.currency) {
    await addNote(
      order,
      `Paystack payment ${reference} didn't match the order total; not marked paid.`,
    );
    await alertAdmins(
      order.reference,
      `Paystack reports ${tx.currency} ${tx.amount / 100} for ${reference}, but the order total is ${order.currency} ${order.total / 100}. The order was not marked paid.`,
      order._id.toString(),
    );
    return "amount_mismatch";
  }
  if (order.paymentStatus === "paid") {
    await alertAdmins(
      order.reference,
      `The customer paid twice (${order.paystackRef} and ${reference}). Refund ${reference} from the Paystack dashboard.`,
      order._id.toString(),
    );
    return "paid_twice";
  }
  if (order.paymentStatus === "failed" || order.paymentStatus === "refunded") {
    await addNote(order, `Paystack payment ${reference} arrived after the order was cancelled.`);
    await alertAdmins(
      order.reference,
      `A card payment (${reference}) arrived for an order that was already cancelled. Refund it from the Paystack dashboard, or contact the customer.`,
      order._id.toString(),
    );
    return "paid_after_cancel";
  }

  await markOrderPaid(order._id.toString(), {
    by: "Paystack",
    message: `Paid${tx.channel ? ` by ${tx.channel}` : ""} via Paystack (${reference})`,
    paystackRef: reference,
    paystack: { transactionId: String(tx.id), ...(tx.channel ? { channel: tx.channel } : {}) },
    allowStockShortfall: true,
  });
  return "paid";
}

/**
 * Before an unpaid card order is cancelled, ask Paystack whether any of its
 * attempts actually succeeded (in case a webhook was missed).
 * Returns "paid", "unpaid", or "unknown" when Paystack couldn't be asked.
 */
export async function reconcilePaystackOrder(
  order: Pick<Order, "reference" | "paystack">,
): Promise<"paid" | "unpaid" | "unknown"> {
  const attempts = order.paystack?.attempts ?? [];
  if (attempts.length === 0) return "unpaid";
  if (!env.paystackReady) return "unknown";
  try {
    for (const a of [...attempts].reverse().slice(0, 3)) {
      if (!a.reference) continue;
      const outcome = await confirmPaystackReference(a.reference);
      if (outcome === "paid" || outcome === "already_paid") return "paid";
      if (outcome !== "not_successful") return "unknown"; // needs a person; don't auto-cancel
    }
    return "unpaid";
  } catch (err) {
    logger.warn({ err, reference: order.reference }, "Couldn't reconcile Paystack order");
    return "unknown";
  }
}

/* ---------------- Refund events ---------------- */

async function handleRefundEvent(event: string, data: Record<string, unknown>): Promise<string> {
  const reference = String(data.transaction_reference ?? "");
  const order = reference ? await OrderModel.findOne({ paystackRef: reference }) : null;
  if (!order) return "unknown_reference";
  const status =
    event === "refund.processed" ? "processed" : event === "refund.failed" ? "failed" : "pending";
  const now = new Date();

  if (order.paymentStatus === "paid") {
    // Refunded from the Paystack dashboard (or our own update failed after calling Paystack).
    await OrderModel.updateOne(
      { _id: order._id, paymentStatus: "paid" },
      {
        $set: {
          paymentStatus: "refunded",
          ...(order.fulfilmentStatus !== "delivered" ? { fulfilmentStatus: "cancelled" } : {}),
          refund: {
            amount: Number(data.amount ?? order.total),
            reason: "Refunded through Paystack",
            at: now,
            by: "Paystack",
            restocked: false,
            status,
          },
        },
        $push: {
          history: {
            type: "payment",
            status: "refunded",
            message: "Refunded through Paystack",
            at: now,
            by: "Paystack",
          },
        },
      },
    );
  } else {
    await OrderModel.updateOne({ _id: order._id }, { $set: { "refund.status": status } });
  }
  if (status === "processed") {
    await OrderModel.updateOne(
      { _id: order._id },
      {
        $push: {
          history: {
            type: "payment",
            status: "refund_processed",
            message: "Refund completed by Paystack",
            at: now,
            by: "Paystack",
          },
        },
      },
    );
  }
  if (status === "failed") {
    await alertAdmins(
      order.reference,
      "Paystack couldn't complete the refund. The amount has been returned to your Paystack balance; refund the customer another way.",
      order._id.toString(),
    );
  }
  return `refund_${status}`;
}

/* ---------------- Webhook ---------------- */

interface WebhookBody {
  event?: string;
  data?: Record<string, unknown>;
}

/**
 * Verifies the signature, skips events we've already processed, and handles
 * the ones we care about. Throws on a bad signature; any other error makes the
 * route answer 500 so Paystack retries.
 */
export async function handlePaystackWebhook(
  rawBody: Buffer | undefined,
  signature: string | undefined,
  body: WebhookBody,
): Promise<string> {
  if (!signatureIsValid(rawBody, signature)) throw unauthorized("Invalid signature");
  const event = String(body.event ?? "");
  const data = body.data ?? {};
  const id = data.id ?? data.reference ?? data.transaction_reference ?? "";
  const key = `${event}:${String(id)}`;

  const record = await PaymentEventModel.findOneAndUpdate(
    { key },
    {
      $setOnInsert: {
        key,
        event,
        reference: String(data.reference ?? data.transaction_reference ?? ""),
        payload: data,
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (record?.processedAt) return "duplicate";

  let outcome: string;
  switch (event) {
    case "charge.success":
      outcome = await confirmPaystackReference(String(data.reference ?? ""));
      break;
    case "refund.processed":
    case "refund.failed":
    case "refund.pending":
    case "refund.processing":
      outcome = await handleRefundEvent(event, data);
      break;
    default:
      outcome = "ignored";
  }
  await PaymentEventModel.updateOne({ key }, { $set: { outcome, processedAt: new Date() } });
  return outcome;
}
