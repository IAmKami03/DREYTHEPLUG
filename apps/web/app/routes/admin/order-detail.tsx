import { useState, type FormEvent } from "react";
import { Link, useOutletContext, useParams } from "react-router";
import {
  ArrowLeft,
  CircleCheck,
  Eye,
  Mail,
  PackageCheck,
  Phone,
  Store,
  Truck,
  Undo2,
  XCircle,
} from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  fulfilmentUpdateSchema,
  nextFulfilmentSteps,
  type AdminOrder,
} from "@dtp/shared";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Totals } from "~/components/checkout/totals";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  fetchTransferProofUrl,
  useAddOrderNote,
  useAdminOrder,
  useCancelOrder,
  useConfirmPayment,
  useRefundOrder,
  useUpdateFulfilment,
} from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { parseForm, type FieldErrors } from "~/lib/form";
import { formatPrice } from "~/lib/money";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast } from "~/lib/toast";
import type { AdminContext } from "./layout";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

function FulfilmentPanel({ order }: { order: AdminOrder }) {
  const update = useUpdateFulfilment(order.id);
  const ask = useConfirm();
  const [errors, setErrors] = useState<FieldErrors>({});
  const steps = nextFulfilmentSteps(order);
  const pickup = order.deliveryMethod === "pickup";
  if (steps.length === 0) return null;

  function ship(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors: fieldErrors } = parseForm(fulfilmentUpdateSchema, {
      status: "shipped",
      ...Object.fromEntries(new FormData(e.currentTarget)),
    });
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    update.mutate(data);
  }

  const confirmStep = async (status: "ready_for_pickup" | "delivered", question: string) => {
    const ok = await ask({
      title: question,
      message: "The customer will be emailed about the update.",
      confirmLabel:
        status === "delivered" ? (pickup ? "Mark collected" : "Mark delivered") : "Mark ready",
    });
    if (ok) {
      update.mutate(
        { status },
        {
          onSuccess: () =>
            toast.success(
              status === "ready_for_pickup"
                ? "Marked ready for pickup"
                : pickup
                  ? "Marked as collected"
                  : "Marked as delivered",
            ),
        },
      );
    }
  };
  const busy = (status: string) => update.isPending && update.variables?.status === status;

  return (
    <Panel title="Fulfilment" className="border-2 border-primary">
      {update.error && (
        <div className="mb-4">
          <Alert tone="error">{update.error.message}</Alert>
        </div>
      )}
      {steps.includes("shipped") && (
        <form onSubmit={ship} noValidate className="grid gap-3 sm:grid-cols-2">
          <p className="text-sm text-muted sm:col-span-2">
            When the parcel leaves the store, add the courier (and tracking, if any). The customer
            is emailed straight away.
          </p>
          <div className="sm:col-span-2">
            <Label htmlFor="carrier">Courier or rider</Label>
            <input
              id="carrier"
              name="carrier"
              placeholder="e.g. GIG Logistics, or the rider's name and number"
              aria-invalid={errors.carrier ? true : undefined}
              className={inputClass}
            />
            <FieldError message={errors.carrier} />
          </div>
          <div>
            <Label htmlFor="trackingNumber">Tracking number (optional)</Label>
            <input id="trackingNumber" name="trackingNumber" className={inputClass} />
          </div>
          <div>
            <Label htmlFor="trackingUrl">Tracking link (optional)</Label>
            <input
              id="trackingUrl"
              name="trackingUrl"
              type="url"
              placeholder="https://"
              aria-invalid={errors.trackingUrl ? true : undefined}
              className={inputClass}
            />
            <FieldError message={errors.trackingUrl} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy("shipped")}>
              <Truck className="size-4" aria-hidden="true" /> Mark as shipped
            </Button>
          </div>
        </form>
      )}
      <div
        className={cn(
          "flex flex-wrap gap-2",
          steps.includes("shipped") && "mt-4 border-t border-line pt-4",
        )}
      >
        {steps.includes("ready_for_pickup") && (
          <Button
            loading={busy("ready_for_pickup")}
            onClick={() =>
              confirmStep("ready_for_pickup", "Tell the customer their order is ready for pickup?")
            }
          >
            <Store className="size-4" aria-hidden="true" /> Ready for pickup
          </Button>
        )}
        {steps.includes("delivered") && (
          <Button
            variant={steps.length > 1 ? "outline" : "primary"}
            loading={busy("delivered")}
            onClick={() =>
              confirmStep(
                "delivered",
                pickup
                  ? "Mark this order as collected by the customer?"
                  : "Mark this order as delivered?",
              )
            }
          >
            <PackageCheck className="size-4" aria-hidden="true" />
            {pickup
              ? "Mark as collected"
              : steps.length > 1
                ? "Handed over in person"
                : "Mark as delivered"}
          </Button>
        )}
      </div>
    </Panel>
  );
}

function RefundPanel({ order }: { order: AdminOrder }) {
  const refund = useRefundOrder(order.id);
  const ask = useConfirm();
  const delivered = order.fulfilmentStatus === "delivered";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [restock, setRestock] = useState(!delivered);
  const card = order.paymentMethod === "paystack";

  return (
    <Panel title={delivered ? "Refund" : "Cancel and refund"}>
      {!open ? (
        <Button variant="danger-ghost" onClick={() => setOpen(true)}>
          <Undo2 className="size-4" aria-hidden="true" /> Refund {formatPrice(order.total)}
        </Button>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-surface p-3">
            {card
              ? `Paystack will send ${formatPrice(order.total)} back to the customer's card or account (usually 5–10 working days). `
              : `Send ${formatPrice(order.total)} back to the customer from your bank app first, then record it here. `}
            {delivered ? "" : "The order will be cancelled. "}The customer is emailed.
          </p>
          <div>
            <Label htmlFor="refund-reason">Reason (sent to the customer)</Label>
            <textarea
              id="refund-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={cn(inputClass, "h-auto py-2")}
            />
          </div>
          {!card && (
            <div>
              <Label htmlFor="refund-reference">Bank transfer reference (internal, optional)</Label>
              <input
                id="refund-reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className={inputClass}
              />
            </div>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
              className="size-4 accent-primary"
            />
            Put the items back in stock (untick for faulty returns)
          </label>
          {refund.error && <Alert tone="error">{refund.error.message}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              loading={refund.isPending}
              disabled={reason.trim().length < 3}
              onClick={async () => {
                const ok = await ask({
                  title: card
                    ? `Refund ${formatPrice(order.total)} through Paystack?`
                    : `Record a refund of ${formatPrice(order.total)}?`,
                  message: card
                    ? "Paystack sends the money back to the customer. This can't be undone."
                    : "Only record this once you've paid the customer back. This can't be undone.",
                  confirmLabel: card ? "Refund now" : "Record refund",
                  tone: "danger",
                });
                if (ok) {
                  refund.mutate(
                    {
                      reason: reason.trim(),
                      restock,
                      ...(reference.trim() ? { reference: reference.trim() } : {}),
                    },
                    { onSuccess: () => toast.success("Refund recorded") },
                  );
                }
              }}
            >
              {card ? "Refund through Paystack" : "Record refund"}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Back
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function NoteForm({ orderId }: { orderId: string }) {
  const add = useAddOrderNote(orderId);
  const [message, setMessage] = useState("");
  return (
    <form
      className="mt-5 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!message.trim()) return;
        add.mutate({ message: message.trim() }, { onSuccess: () => setMessage("") });
      }}
    >
      <label htmlFor="order-note" className="mb-1 block text-sm font-medium">
        Internal note (customers never see these)
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="order-note"
          value={message}
          maxLength={500}
          onChange={(e) => setMessage(e.target.value)}
          className={inputClass}
        />
        <Button type="submit" variant="outline" size="sm" className="h-10" loading={add.isPending}>
          Add note
        </Button>
      </div>
      {add.error && <p className="mt-1 text-sm text-danger">{add.error.message}</p>}
    </form>
  );
}

export default function AdminOrderDetail() {
  const { id = "" } = useParams();
  const { user } = useOutletContext<AdminContext>();
  const { data: order, isPending, error } = useAdminOrder(id);
  const confirm = useConfirmPayment(id);
  const ask = useConfirm();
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
            <FulfilmentBadge
              status={order.fulfilmentStatus}
              deliveryMethod={order.deliveryMethod}
            />
          </div>
        }
      >
        Placed {when(order.createdAt)} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
        {order.receiptNumber && ` · Receipt ${order.receiptNumber}`}
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {order.stockShortfall && (
            <Alert tone="error">
              Paid by card after the payment window, when some items had already sold out. Restock
              the items or refund this order.
            </Alert>
          )}
          {order.paymentMethod === "paystack" && order.paymentStatus === "awaiting_payment" && (
            <Panel title="Waiting for card payment">
              <p className="text-sm text-muted">
                Paystack confirms card payments automatically; there&apos;s nothing to do here.
                {order.paystack?.attempts
                  ? ` The customer has opened Paystack ${order.paystack.attempts} time${order.paystack.attempts === 1 ? "" : "s"}.`
                  : " The customer hasn't opened Paystack yet."}{" "}
                Unpaid card orders are cancelled when their window passes.
              </p>
            </Panel>
          )}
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
                onClick={async () => {
                  const ok = await ask({
                    title: `Confirm ${formatPrice(order.total)} received?`,
                    message: `For order ${order.reference}. The customer will be emailed a receipt.`,
                    confirmLabel: "Yes, payment received",
                    icon: CircleCheck,
                  });
                  if (ok) {
                    confirm.mutate(note.trim() ? { note: note.trim() } : {}, {
                      onSuccess: () =>
                        toast.success("Payment confirmed", {
                          description: "The receipt is on its way to the customer.",
                        }),
                    });
                  }
                }}
              >
                <CircleCheck className="size-4" aria-hidden="true" /> Confirm payment received
              </Button>
            </Panel>
          )}

          <FulfilmentPanel order={order} />

          {order.refund && (
            <Panel title="Refunded">
              <p className="text-sm">
                {formatPrice(order.refund.amount)} on {when(order.refund.at)}
                {order.refund.by ? ` by ${order.refund.by}` : ""}
              </p>
              <p className="mt-1 text-sm text-muted">
                {order.refund.reason}
                {order.refund.reference ? ` · Ref ${order.refund.reference}` : ""}
                {order.refund.restocked ? " · Items returned to stock" : " · Not restocked"}
                {order.paymentMethod === "paystack" && ` · Paystack refund ${order.refund.status}`}
              </p>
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
                    <p className="font-medium">
                      {h.type === "note" && (
                        <span className="mr-1 rounded bg-warning/10 px-1.5 py-0.5 text-xs font-semibold text-warning">
                          Internal note
                        </span>
                      )}
                      {h.message || h.status}
                    </p>
                    <p className="text-xs text-muted">
                      {when(h.at)}
                      {h.by ? ` · ${h.by}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <NoteForm orderId={order.id} />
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
          {order.paystack?.reference && (
            <Panel title="Paystack">
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Reference</dt>
                  <dd className="font-mono text-xs break-all">{order.paystack.reference}</dd>
                </div>
                {order.paystack.channel && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Paid with</dt>
                    <dd className="capitalize">{order.paystack.channel.replaceAll("_", " ")}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-2 text-xs text-muted">
                Search this reference in your Paystack dashboard for full details.
              </p>
            </Panel>
          )}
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
            {order.carrier && (
              <p className="mt-3 text-sm">
                <strong>Shipped with</strong> {order.carrier}
                {order.trackingNumber ? ` · ${order.trackingNumber}` : ""}
                {order.trackingUrl && (
                  <>
                    {" · "}
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary hover:underline"
                    >
                      Tracking link
                    </a>
                  </>
                )}
              </p>
            )}
            {order.notes && (
              <p className="mt-3 rounded-lg bg-surface p-3 text-sm">
                <strong>Note:</strong> {order.notes}
              </p>
            )}
          </Panel>

          {order.paymentStatus === "paid" && user.role === "admin" && <RefundPanel order={order} />}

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
