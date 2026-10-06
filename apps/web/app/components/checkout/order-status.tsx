import {
  FULFILMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type FulfilmentStatus,
  type PaymentStatus,
} from "@dtp/shared";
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

export function FulfilmentBadge({ status }: { status: FulfilmentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
        fulfilmentTone[status],
      )}
    >
      {FULFILMENT_STATUS_LABELS[status]}
    </span>
  );
}
