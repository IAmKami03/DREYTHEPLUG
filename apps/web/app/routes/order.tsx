import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleCheck,
  CircleX,
  Download,
  ExternalLink,
  LoaderCircle,
  PackageCheck,
  Undo2,
} from "lucide-react";
import type { OrderView } from "@dtp/shared";
import { API_PREFIX, PAYMENT_METHOD_LABELS } from "@dtp/shared/core";
import { BankTransferPanel } from "~/components/checkout/bank-transfer-panel";
import { CardPaymentPanel } from "~/components/checkout/card-payment-panel";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Totals } from "~/components/checkout/totals";
import { ProductImage } from "~/components/catalog/product-image";
import { OrderProgress } from "~/components/orders/order-progress";
import { Alert } from "~/components/ui/alert";
import { Button, ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { trackPurchase } from "~/lib/analytics";
import { ApiError, api } from "~/lib/api";
import { formatPrice } from "~/lib/money";
import { orderHeaders, orderToken, rememberOrderToken } from "~/lib/order-access";
import { downloadReceipt, responseError } from "~/lib/receipt";
import { seo } from "~/lib/seo";
import { site, whatsappLink } from "~/lib/site";

export const meta = () => seo({ title: "Your order", noindex: true });

export default function OrderPage() {
  const { ref = "" } = useParams();
  const reference = ref.toUpperCase();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const justPlaced = params.get("placed") === "1";
  // From the link on first visit, or saved on this device for later visits.
  // (The page renders a spinner on the server, so reading storage here is safe.)
  const [token] = useState<string | undefined>(
    () =>
      params.get("token") ?? (typeof window === "undefined" ? undefined : orderToken(reference)),
  );
  const [downloading, setDownloading] = useState(false);
  // Back from Paystack's checkout: wait for the webhook to confirm the payment.
  const [confirming] = useState(() => params.get("paystack") === "return");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setSlow(true), 90_000);
    return () => clearTimeout(t);
  }, [confirming]);

  // Move the token out of the address bar into local storage.
  // (Paystack's return parameters are tidied away too.)
  useEffect(() => {
    const fromUrl = params.get("token");
    const keys = ["token", "paystack", "reference", "trxref"].filter((k) => params.has(k));
    if (keys.length === 0) return;
    if (fromUrl) rememberOrderToken(reference, fromUrl);
    const next = new URLSearchParams(params);
    for (const k of keys) next.delete(k);
    setParams(next, { replace: true });
  }, [params, reference, setParams]);

  const query = useQuery({
    queryKey: ["order", reference, token],
    queryFn: () => api<OrderView>(`/orders/${reference}`, { headers: orderHeaders(token) }),
    retry: false,
    // Refresh while waiting for staff to confirm.
    refetchInterval: (q) => {
      const status = q.state.data?.order.paymentStatus;
      if (status === "awaiting_payment" && confirming && !slow) return 3_000;
      return status === "proof_uploaded" ? 30_000 : false;
    },
  });

  // Purchase is reported once the payment is confirmed (no-op without analytics consent).
  const paidOrder = query.data?.order.paymentStatus === "paid" ? query.data.order : undefined;
  useEffect(() => {
    if (!paidOrder) return;
    trackPurchase(
      {
        reference: paidOrder.reference,
        total: paidOrder.total,
        items: paidOrder.items.map((l) => ({
          id: l.productId,
          name: l.name,
          variant: l.variantLabel,
          price: l.unitPrice,
          quantity: l.quantity,
        })),
      },
      paidOrder.currency,
    );
  }, [paidOrder]);

  async function uploadProof(file: File) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(`${API_PREFIX}/orders/${reference}/transfer-proof`, {
      method: "POST",
      credentials: "include",
      headers: orderHeaders(token),
      body,
    });
    if (!res.ok) throw await responseError(res);
    qc.setQueryData(["order", reference, token], (await res.json()) as OrderView);
  }

  const [receiptError, setReceiptError] = useState<string | null>(null);
  async function getReceipt() {
    setDownloading(true);
    setReceiptError(null);
    try {
      await downloadReceipt(reference, query.data?.order.receiptNumber ?? reference, token);
    } catch (err) {
      setReceiptError((err as Error).message);
    } finally {
      setDownloading(false);
    }
  }

  if (query.isPending) {
    return (
      <Container className="flex justify-center py-20">
        <LoaderCircle
          className="size-8 animate-spin text-primary"
          aria-label="Loading your order"
        />
      </Container>
    );
  }

  if (query.error) {
    const notFound =
      query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 400);
    return (
      <Container className="max-w-xl py-16 text-center">
        <h1 className="font-display text-2xl">
          {notFound ? "We couldn't open this order" : "Something went wrong"}
        </h1>
        <p className="mt-3 text-muted">
          {notFound
            ? "Use the link in your order email, or sign in to the account you ordered with."
            : query.error.message}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <ButtonLink to={`/sign-in?redirect=/order/${reference}`}>Sign in</ButtonLink>
          <ButtonLink to="/track-order" variant="outline">
            Track an order
          </ButtonLink>
        </div>
      </Container>
    );
  }

  const { order, bankAccounts } = query.data;
  const awaitingTransfer =
    order.paymentMethod === "bank_transfer" &&
    ["awaiting_payment", "proof_uploaded"].includes(order.paymentStatus);
  const cancelled = order.fulfilmentStatus === "cancelled" && order.paymentStatus !== "refunded";
  const wasPaid = order.paymentStatus === "paid" || order.paymentStatus === "refunded";

  return (
    <Container className="max-w-4xl py-8">
      {justPlaced && (
        <div className="mb-6">
          <Alert tone="success">
            Thank you, {order.customer.name.split(" ")[0]}! Your order has been placed and the
            details are on their way to {order.customer.email}.
          </Alert>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Order</p>
          <h1 className="font-display text-2xl sm:text-3xl">{order.reference}</h1>
          <p className="mt-1 text-sm text-muted">
            Placed{" "}
            {new Date(order.createdAt).toLocaleString("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        </div>
        <div className="flex gap-2">
          <PaymentBadge status={order.paymentStatus} />
          <FulfilmentBadge status={order.fulfilmentStatus} deliveryMethod={order.deliveryMethod} />
        </div>
      </div>

      <div className="mt-6 space-y-6">
        <OrderProgress order={order} />

        {order.paymentMethod === "paystack" && order.paymentStatus === "awaiting_payment" && (
          <CardPaymentPanel
            order={order}
            token={token}
            available={query.data.cardPaymentAvailable ?? false}
            confirming={confirming}
            slow={slow}
          />
        )}

        {awaitingTransfer && bankAccounts && (
          <BankTransferPanel order={order} bankAccounts={bankAccounts} onUpload={uploadProof} />
        )}

        {order.refund && (
          <div className="rounded-[var(--radius-card)] bg-surface p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold text-primary">
              <Undo2 className="size-5" aria-hidden="true" />
              {formatPrice(order.refund.amount)} refunded on{" "}
              {new Date(order.refund.at).toLocaleDateString("en-NG", { dateStyle: "medium" })}
            </p>
            {order.refund.reason && <p className="mt-2 text-ink">{order.refund.reason}</p>}
            {order.paymentMethod === "paystack" && (
              <p className="mt-2 text-muted">
                {order.refund.status === "processed"
                  ? "Paystack has sent the money back. Banks can take a few days to show it."
                  : order.refund.status === "failed"
                    ? "Paystack couldn't complete this refund. We'll contact you to pay it back another way."
                    : "Paystack is processing this refund. It usually reaches your account in 5–10 working days."}
              </p>
            )}
          </div>
        )}

        {wasPaid && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] bg-success/10 p-5">
            <p className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck className="size-5" aria-hidden="true" />
              Payment confirmed{order.receiptNumber ? ` · Receipt ${order.receiptNumber}` : ""}
            </p>
            <Button variant="outline" onClick={() => void getReceipt()} loading={downloading}>
              <Download className="size-4" aria-hidden="true" /> Download receipt
            </Button>
            {receiptError && (
              <p role="alert" className="w-full text-sm text-danger">
                {receiptError}
              </p>
            )}
          </div>
        )}

        {cancelled && (
          <div className="rounded-[var(--radius-card)] bg-danger/10 p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold text-danger">
              <CircleX className="size-5" aria-hidden="true" />
              {order.paymentStatus === "expired"
                ? "This order was cancelled because payment wasn't received in time."
                : "This order was cancelled."}
            </p>
            <p className="mt-2 text-ink">
              Already paid?{" "}
              <a
                href={whatsappLink(
                  site.whatsappNumber,
                  `Hi, I paid for order ${order.reference} but it shows as cancelled.`,
                )}
                className="font-semibold text-primary underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Message us on WhatsApp
              </a>{" "}
              with your reference and we&apos;ll sort it out.
            </p>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
          <section
            aria-labelledby="items"
            className="rounded-[var(--radius-card)] border border-line bg-white p-5"
          >
            <h2 id="items" className="mb-4 text-base font-semibold">
              Items
            </h2>
            <ul className="divide-y divide-line">
              {order.items.map((l) => (
                <li key={l.variantId} className="flex gap-3 py-3 text-sm">
                  <ProductImage
                    image={l.image}
                    alt={l.name}
                    sizes="56px"
                    widths={[112]}
                    className="size-14 shrink-0 rounded-lg border border-line"
                  />
                  <div className="min-w-0 flex-1">
                    <Link to={`/product/${l.slug}`} className="font-medium hover:text-primary">
                      {l.name}
                    </Link>
                    <p className="text-xs text-muted">
                      {[l.variantLabel, `Qty ${l.quantity}`].filter(Boolean).join(" · ")}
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
          </section>

          <aside className="space-y-4 text-sm">
            <div className="rounded-[var(--radius-card)] border border-line bg-white p-5">
              <h2 className="mb-2 font-semibold">
                {order.deliveryMethod === "pickup" ? "Pickup" : "Delivery"}
              </h2>
              {order.deliveryMethod === "pickup" ? (
                <p className="text-muted">
                  Collect in store. We&apos;ll message you when it&apos;s ready.
                </p>
              ) : (
                <address className="text-muted not-italic">
                  {order.customer.name}
                  <br />
                  {order.address?.line1}
                  {order.address?.line2 && (
                    <>
                      <br />
                      {order.address.line2}
                    </>
                  )}
                  <br />
                  {[order.address?.city, order.address?.state].filter(Boolean).join(", ")}
                  {order.deliveryZone && (
                    <>
                      <br />
                      <span className="text-ink">
                        {order.deliveryZone.name}
                        {order.deliveryZone.eta ? ` · ${order.deliveryZone.eta}` : ""}
                      </span>
                    </>
                  )}
                </address>
              )}
              {order.carrier && (
                <div className="mt-3 text-ink">
                  <p className="flex items-center gap-2">
                    <PackageCheck className="size-4 shrink-0 text-secondary" aria-hidden="true" />
                    {order.carrier}
                    {order.trackingNumber ? `: ${order.trackingNumber}` : ""}
                  </p>
                  {order.trackingUrl && (
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      Track delivery <ExternalLink className="size-3.5" aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </div>
              )}
            </div>
            <div className="rounded-[var(--radius-card)] border border-line bg-white p-5">
              <h2 className="mb-2 font-semibold">Payment</h2>
              <p className="text-muted">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</p>
            </div>
          </aside>
        </div>
      </div>
    </Container>
  );
}
