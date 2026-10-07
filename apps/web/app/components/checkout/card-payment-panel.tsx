import { useState } from "react";
import { Clock, CreditCard, LoaderCircle } from "lucide-react";
import type { Order } from "@dtp/shared";
import { api } from "~/lib/api";
import { formatPrice } from "~/lib/money";
import { orderHeaders } from "~/lib/order-access";
import { leaveSite } from "~/lib/redirect";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

/**
 * Card order still awaiting payment. After Paystack sends the customer back
 * we only wait: the order is marked paid by Paystack's webhook, never by
 * this page.
 */
export function CardPaymentPanel({
  order,
  token,
  available,
  confirming,
  slow,
}: {
  order: Order;
  token?: string;
  available: boolean;
  /** Just back from Paystack. */
  confirming: boolean;
  /** Still not confirmed after a while. */
  slow: boolean;
}) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deadline = order.expiresAt
    ? new Date(order.expiresAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
    : undefined;

  async function payNow() {
    setStarting(true);
    setError(null);
    try {
      const { authorizationUrl } = await api<{ authorizationUrl: string }>(
        `/orders/${order.reference}/paystack`,
        { method: "POST", headers: orderHeaders(token) },
      );
      leaveSite(authorizationUrl);
    } catch (err) {
      setError((err as Error).message);
      setStarting(false);
    }
  }

  if (confirming && !slow) {
    return (
      <section
        aria-live="polite"
        className="flex items-center gap-3 rounded-[var(--radius-card)] border-2 border-primary bg-white p-5"
      >
        <LoaderCircle className="size-6 shrink-0 animate-spin text-primary" aria-hidden="true" />
        <div>
          <h2 className="font-semibold">Confirming your payment…</h2>
          <p className="text-sm text-muted">
            This usually takes a few seconds. Please don&apos;t pay again.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="card-payment"
      className="rounded-[var(--radius-card)] border-2 border-primary bg-white p-5"
    >
      <h2 id="card-payment" className="flex items-center gap-2 text-lg font-semibold">
        <CreditCard className="size-5 text-primary" aria-hidden="true" />
        {confirming ? "We haven't had confirmation yet" : "Complete your payment"}
      </h2>
      <p className="mt-2 text-sm text-muted">
        {confirming
          ? "If money left your account, there's no need to pay again: we'll email your receipt as soon as Paystack confirms it. If you cancelled, you can try again below."
          : `Pay ${formatPrice(order.total)} securely with Paystack (card, bank transfer or USSD).`}
      </p>
      {deadline && (
        <p className="mt-2 flex items-center gap-1.5 text-sm">
          <Clock className="size-4 text-secondary" aria-hidden="true" />
          Your items are reserved until {deadline}.
        </p>
      )}
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {available ? (
        <Button
          variant="gradient"
          size="lg"
          className="mt-4 w-full sm:w-auto"
          loading={starting}
          onClick={() => void payNow()}
        >
          {confirming ? "Try paying again" : `Pay ${formatPrice(order.total)} now`}
        </Button>
      ) : (
        <p className="mt-4 rounded-lg bg-surface p-3 text-sm">
          Card payments are unavailable right now. Please contact us to complete your order.
        </p>
      )}
    </section>
  );
}
