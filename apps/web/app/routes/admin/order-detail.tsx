import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, CircleCheck, Eye, Mail, Phone, XCircle } from "lucide-react";
import { PAYMENT_METHOD_LABELS } from "@dtp/shared";
import { PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Totals } from "~/components/checkout/totals";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  fetchTransferProofUrl,
  useAdminOrder,
  useCancelOrder,
  useConfirmPayment,
} from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { formatPrice } from "~/lib/money";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

export default function AdminOrderDetail() {
  const { id = "" } = useParams();
  const { data: order, isPending, error } = useAdminOrder(id);
  const confirm = useConfirmPayment(id);
  const cancel = useCancelOrder(id);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  if (isPending) return <p className="text-muted">Loading…</p>;
  if (error || !order) return <Alert tone="error">{error?.message ?? "Order not found"}</Alert>;

  const unpaid = ["awaiting_payment", "proof_uploaded", "expired"].includes(order.paymentStatus);
  const canConfirm = order.paymentMethod === "bank_transfer" && unpaid;
  const canCancel = ["awaiting_payment", "proof_uploaded"].includes(order.paymentStatus);

  async function viewProof() {
    setProofError(null);
    setOpening(true);
    // Open the tab synchronously (popup blockers), then point it at the signed link.
    const win = window.open("", "_blank");
    if (win) win.opener = null;
    try {
      const { url } = await fetchTransferProofUrl(id);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (err) {
      win?.close();
      setProofError((err as Error).message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <Link
        to="/admin/orders"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Orders
      </Link>
      <PageHeader
        title={order.reference}
        actions={
          <div className="flex gap-2">
            <PaymentBadge status={order.paymentStatus} />
            <FulfilmentBadge status={order.fulfilmentStatus} />
          </div>
        }
      >
        Placed {when(order.createdAt)} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
        {order.receiptNumber && ` · Receipt ${order.receiptNumber}`}
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {canConfirm && (
            <Panel title="Confirm bank transfer" className="border-2 border-primary">
              <p className="text-sm text-muted">
                Check your bank app for{" "}
                <strong className="text-ink">{formatPrice(order.total)}</strong> with reference{" "}
                <strong className="text-ink">{order.reference}</strong> (or from{" "}
                {order.customer.name}) before confirming.
                {order.paymentStatus === "expired" &&
                  " This order has expired; confirming will re-reserve the items if they're still in stock."}
              </p>
              {order.transferProof ? (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-surface p-3 text-sm">
                  <span>
                    Proof uploaded {when(order.transferProof.uploadedAt)} (
                    {order.transferProof.contentType === "application/pdf" ? "PDF" : "image"})
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void viewProof()}
                    loading={opening}
                  >
                    <Eye className="size-4" aria-hidden="true" /> View proof
                  </Button>
                </div>
              ) : (
                <p className="mt-4 rounded-lg bg-surface p-3 text-sm text-muted">
                  No proof uploaded. The customer may have sent it on WhatsApp.
                </p>
              )}
              {proofError && (
                <div className="mt-3">
                  <Alert tone="error">{proofError}</Alert>
                </div>
              )}
              <label htmlFor="confirm-note" className="mt-4 block text-sm font-medium">
                Note (optional, internal)
              </label>
              <input
                id="confirm-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Seen in GTBank, 14:05"
                className={cn(inputClass, "mt-1")}
              />
              {confirm.error && (
                <div className="mt-3">
                  <Alert tone="error">{confirm.error.message}</Alert>
                </div>
              )}
              <Button
                className="mt-4"
                loading={confirm.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Confirm ${formatPrice(order.total)} received for ${order.reference}? The customer will be emailed a receipt.`,
                    )
                  ) {
                    confirm.mutate(note.trim() ? { note: note.trim() } : {});
                  }
                }}
              >
                <CircleCheck className="size-4" aria-hidden="true" /> Confirm payment received
              </Button>
            </Panel>
          )}

          <Panel title="Items">
            <ul className="divide-y divide-line text-sm">
              {order.items.map((l) => (
                <li key={l.variantId} className="flex justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{l.name}</p>
                    <p className="text-xs text-muted">
                      {[l.variantLabel, l.sku, `${l.quantity} × ${formatPrice(l.unitPrice)}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="font-medium tabular-nums">{formatPrice(l.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-line pt-4">
              <Totals
                subtotal={order.subtotal}
                discount={order.discount}
                couponCode={order.coupon?.code}
                deliveryFee={order.deliveryFee}
                deliveryLabel={order.deliveryMethod === "pickup" ? "In-store pickup" : "Delivery"}
                total={order.total}
              />
            </div>
          </Panel>

          <Panel title="History">
            <ol className="space-y-3 text-sm">
              {[...order.history].reverse().map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span
                    className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium">{h.message || h.status}</p>
                    <p className="text-xs text-muted">
                      {when(h.at)}
                      {h.by ? ` · ${h.by}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <p className="font-medium">{order.customer.name}</p>
            <p className="mt-2 flex items-center gap-2 text-sm">
              <Phone className="size-4 text-secondary" aria-hidden="true" />
              <a
                href={`tel:${order.customer.phone.replace(/\s/g, "")}`}
                className="hover:text-primary"
              >
                {order.customer.phone}
              </a>
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm">
              <Mail className="size-4 text-secondary" aria-hidden="true" />
              <a href={`mailto:${order.customer.email}`} className="break-all hover:text-primary">
                {order.customer.email}
              </a>
            </p>
            <p className="mt-2 text-xs text-muted">
              {order.userId ? "Registered customer" : "Guest checkout"}
            </p>
          </Panel>
          <Panel title={order.deliveryMethod === "pickup" ? "Pickup" : "Delivery"}>
            {order.deliveryMethod === "pickup" ? (
              <p className="text-sm">In-store pickup</p>
            ) : (
              <address className="text-sm not-italic">
                {order.address?.line1}
                {order.address?.line2 && (
                  <>
                    <br />
                    {order.address.line2}
                  </>
                )}
                <br />
                {[order.address?.city, order.address?.state].filter(Boolean).join(", ")}
                {order.address?.landmark && (
                  <>
                    <br />
                    <span className="text-muted">Near {order.address.landmark}</span>
                  </>
                )}
                <br />
                <span className="text-muted">
                  {order.deliveryZone?.name} · {order.deliveryZone?.eta}
                </span>
              </address>
            )}
            {order.notes && (
              <p className="mt-3 rounded-lg bg-surface p-3 text-sm">
                <strong>Note:</strong> {order.notes}
              </p>
            )}
          </Panel>

          {canCancel && (
            <Panel title="Cancel order">
              {!showCancel ? (
                <Button variant="danger-ghost" onClick={() => setShowCancel(true)}>
                  <XCircle className="size-4" aria-hidden="true" /> Cancel this order
                </Button>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="cancel-reason" className="block text-sm font-medium">
                    Reason (sent to the customer)
                  </label>
                  <textarea
                    id="cancel-reason"
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className={cn(inputClass, "h-auto py-2")}
                  />
                  {cancel.error && <Alert tone="error">{cancel.error.message}</Alert>}
                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      loading={cancel.isPending}
                      disabled={reason.trim().length < 3}
                      onClick={() => cancel.mutate({ reason: reason.trim() })}
                    >
                      Cancel order and release stock
                    </Button>
                    <Button variant="ghost" onClick={() => setShowCancel(false)}>
                      Keep order
                    </Button>
                  </div>
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
