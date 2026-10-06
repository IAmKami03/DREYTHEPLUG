import { Truck } from "lucide-react";
import { formatPrice } from "~/lib/money";

interface Props {
  subtotal: number;
  discount: number;
  couponCode?: string;
  /** undefined = not chosen yet ("calculated at checkout"). */
  deliveryFee?: number;
  deliveryLabel?: string;
  freeDeliveryRemaining?: number;
  total: number;
  totalLabel?: string;
}

/** Subtotal → discount → delivery → total, as priced by the server. */
export function Totals({
  subtotal,
  discount,
  couponCode,
  deliveryFee,
  deliveryLabel = "Delivery",
  freeDeliveryRemaining,
  total,
  totalLabel = "Total",
}: Props) {
  return (
    <div className="space-y-3 text-sm">
      <dl className="space-y-2">
        <div className="flex justify-between">
          <dt className="text-muted">Subtotal</dt>
          <dd className="font-medium tabular-nums">{formatPrice(subtotal)}</dd>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-success">
            <dt>Discount{couponCode ? ` (${couponCode})` : ""}</dt>
            <dd className="font-medium tabular-nums">−{formatPrice(discount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-muted">{deliveryLabel}</dt>
          <dd className="font-medium tabular-nums">
            {deliveryFee === undefined ? (
              <span className="text-muted">Calculated at checkout</span>
            ) : deliveryFee === 0 ? (
              "Free"
            ) : (
              formatPrice(deliveryFee)
            )}
          </dd>
        </div>
        <div className="flex justify-between border-t border-line pt-3 text-base">
          <dt className="font-semibold">{totalLabel}</dt>
          <dd className="font-bold text-primary tabular-nums">{formatPrice(total)}</dd>
        </div>
      </dl>
      {freeDeliveryRemaining !== undefined && freeDeliveryRemaining > 0 && (
        <p className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-xs text-ink">
          <Truck className="size-4 shrink-0 text-secondary" aria-hidden="true" />
          Add {formatPrice(freeDeliveryRemaining)} more for free delivery.
        </p>
      )}
    </div>
  );
}
