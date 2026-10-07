import type { Order, TrackedOrder } from "@dtp/shared";

type ProgressOrder = Pick<
  Order | TrackedOrder,
  "deliveryMethod" | "paymentMethod" | "paymentStatus" | "fulfilmentStatus" | "history"
>;

export interface ProgressStep {
  key: "placed" | "paid" | "dispatched" | "delivered";
  label: string;
  state: "done" | "current" | "upcoming";
  /** ISO time the step was reached. */
  at?: string;
  /** Shown under the current step. */
  hint?: string;
}

export interface OrderProgress {
  steps: ProgressStep[];
  /** Set when the order won't go any further. */
  stopped?: string;
}

const lastAt = (o: ProgressOrder, statuses: string[]) =>
  [...o.history].reverse().find((h) => statuses.includes(h.status))?.at;

/** Placed → paid → shipped / ready for pickup → delivered / collected. */
export function orderProgress(o: ProgressOrder): OrderProgress {
  const pickup = o.deliveryMethod === "pickup";
  const wasPaid = o.paymentStatus === "paid" || o.paymentStatus === "refunded";
  const dispatched = ["shipped", "ready_for_pickup", "delivered"].includes(o.fulfilmentStatus);
  const delivered = o.fulfilmentStatus === "delivered";

  const stopped =
    o.paymentStatus === "refunded"
      ? "Refunded"
      : o.paymentStatus === "expired"
        ? "Cancelled: payment wasn't received in time"
        : o.fulfilmentStatus === "cancelled"
          ? "Cancelled"
          : undefined;

  const reached = [true, wasPaid, dispatched, delivered];
  const hints = [
    "",
    o.paymentStatus === "proof_uploaded"
      ? "We're checking your payment"
      : o.paymentMethod === "bank_transfer"
        ? "Waiting for your bank transfer"
        : "Waiting for payment",
    pickup ? "We're getting your order ready" : "We're packing your order",
    pickup ? "Ready and waiting for you in store" : "On its way to you",
  ];
  const firstOpen = reached.indexOf(false);

  const base: Omit<ProgressStep, "state">[] = [
    { key: "placed", label: "Order placed", at: lastAt(o, ["awaiting_payment"]) },
    { key: "paid", label: "Payment confirmed", at: lastAt(o, ["paid"]) },
    {
      key: "dispatched",
      label: pickup ? "Ready for pickup" : "Shipped",
      at: lastAt(o, [pickup ? "ready_for_pickup" : "shipped"]),
    },
    { key: "delivered", label: pickup ? "Collected" : "Delivered", at: lastAt(o, ["delivered"]) },
  ];

  const steps = base.map((s, i): ProgressStep => {
    const state = reached[i] ? "done" : !stopped && i === firstOpen ? "current" : "upcoming";
    const step: ProgressStep = { key: s.key, label: s.label, state };
    if (reached[i] && s.at) step.at = s.at;
    if (state === "current" && hints[i]) step.hint = hints[i];
    return step;
  });
  return stopped ? { steps, stopped } : { steps };
}
