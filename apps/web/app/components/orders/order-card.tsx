import { useState } from "react";
import { Link } from "react-router";
import { ChevronRight, Download } from "lucide-react";
import type { Order } from "@dtp/shared";
import { ProductImage } from "~/components/catalog/product-image";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Button } from "~/components/ui/button";
import { formatPrice } from "~/lib/money";
import { downloadReceipt } from "~/lib/receipt";

/** One order in the customer's order history. */
export function OrderCard({ order }: { order: Order }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = order.items.reduce((n, l) => n + l.quantity, 0);

  async function receipt() {
    setBusy(true);
    setError(null);
    try {
      await downloadReceipt(order.reference, order.receiptNumber ?? order.reference);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            <Link to={`/order/${order.reference}`} className="hover:text-primary">
              {order.reference}
            </Link>
          </h3>
          <p className="text-sm text-muted">
            {new Date(order.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })} ·{" "}
            {count} item{count === 1 ? "" : "s"} · {formatPrice(order.total)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PaymentBadge status={order.paymentStatus} />
          <FulfilmentBadge status={order.fulfilmentStatus} deliveryMethod={order.deliveryMethod} />
        </div>
      </div>
      <ul className="mt-3 flex gap-2" aria-label="Items">
        {order.items.slice(0, 4).map((l) => (
          <li key={l.variantId}>
            <ProductImage
              image={l.image}
              alt={l.name}
              sizes="48px"
              widths={[96]}
              className="size-12 rounded-lg border border-line"
            />
          </li>
        ))}
        {order.items.length > 4 && (
          <li className="flex size-12 items-center justify-center rounded-lg bg-surface text-xs font-semibold text-muted">
            +{order.items.length - 4}
          </li>
        )}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          to={`/order/${order.reference}`}
          className="inline-flex h-9 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          View order <ChevronRight className="size-4" aria-hidden="true" />
          <span className="sr-only">{order.reference}</span>
        </Link>
        {order.receiptNumber && (
          <Button variant="outline" size="sm" loading={busy} onClick={() => void receipt()}>
            <Download className="size-4" aria-hidden="true" /> Receipt
            <span className="sr-only"> for {order.reference}</span>
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </article>
  );
}
