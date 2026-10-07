import {
  PAYMENT_STATUS_LABELS,
  fulfilmentLabel,
  type DeliveryMethod,
  type FulfilmentStatus,
  type PaymentStatus,
} from "@dtp/shared/core";
import { cn } from "~/lib/cn";

const paymentTone: Record<PaymentStatus, string> = {
  awaiting_payment: "bg-warning/10 text-warning",
  proof_uploaded: "bg-surface text-primary",
  paid: "bg-success/10 text-success",
  failed: "bg-danger/10 text-danger",
  expired: "bg-danger/10 text-danger",
  refunded: "bg-line text-muted",
};

const fulfilmentTone: Record<FulfilmentStatus, string> = {
  pending: "bg-line text-muted",
  processing: "bg-surface text-primary",
  ready_for_pickup: "bg-surface text-primary",
  shipped: "bg-surface text-primary",
  delivered: "bg-success/10 text-success",
  cancelled: "bg-danger/10 text-danger",
};

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
        paymentTone[status],
      )}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function FulfilmentBadge({
  status,
  deliveryMethod = "delivery",
}: {
  status: FulfilmentStatus;
  deliveryMethod?: DeliveryMethod;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
        fulfilmentTone[status],
      )}
    >
      {fulfilmentLabel(status, deliveryMethod)}
    </span>
  );
}
