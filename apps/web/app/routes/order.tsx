import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, Download, LoaderCircle, PackageCheck } from "lucide-react";
import { API_PREFIX, PAYMENT_METHOD_LABELS, type ApiErrorBody, type OrderView } from "@dtp/shared";
import { BankTransferPanel } from "~/components/checkout/bank-transfer-panel";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Totals } from "~/components/checkout/totals";
import { ProductImage } from "~/components/catalog/product-image";
import { Alert } from "~/components/ui/alert";
import { Button, ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { ApiError, api } from "~/lib/api";
import { formatPrice } from "~/lib/money";
import { orderHeaders, orderToken, rememberOrderToken } from "~/lib/order-access";
import { seo } from "~/lib/seo";
import { site, whatsappLink } from "~/lib/site";

export const meta = () => seo({ title: "Your order", noindex: true });

async function apiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(
    res.status,
    body?.error.code ?? "HTTP_ERROR",
    body?.error.message ?? "Something went wrong.",
    body?.error.fields,
  );
}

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

  // Move the token out of the address bar into local storage.
  useEffect(() => {
    const fromUrl = params.get("token");
    if (!fromUrl) return;
    rememberOrderToken(reference, fromUrl);
    const next = new URLSearchParams(params);
    next.delete("token");
    setParams(next, { replace: true });
  }, [params, reference, setParams]);

  const query = useQuery({
    queryKey: ["order", reference, token],
    queryFn: () => api<OrderView>(`/orders/${reference}`, { headers: orderHeaders(token) }),
    retry: false,
    // Refresh while waiting for staff to confirm.
    refetchInterval: (q) =>
      q.state.data?.order.paymentStatus === "proof_uploaded" ? 30_000 : false,
  });

  async function uploadProof(file: File) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(`${API_PREFIX}/orders/${reference}/transfer-proof`, {
      method: "POST",
      credentials: "include",
      headers: orderHeaders(token),
      body,
    });
    if (!res.ok) throw await apiError(res);
    qc.setQueryData(["order", reference, token], (await res.json()) as OrderView);
  }

  async function downloadReceipt() {
    setDownloading(true);
    try {
      const res = await fetch(`${API_PREFIX}/orders/${reference}/receipt.pdf`, {
        credentials: "include",
        headers: orderHeaders(token),
      });
      if (!res.ok) throw await apiError(res);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${query.data?.order.receiptNumber ?? reference}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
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
  const cancelled = order.fulfilmentStatus === "cancelled";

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
          <FulfilmentBadge status={order.fulfilmentStatus} />
        </div>
      </div>

      <div className="mt-6 space-y-6">
        {awaitingTransfer && bankAccounts && (
          <BankTransferPanel order={order} bankAccounts={bankAccounts} onUpload={uploadProof} />
        )}

        {order.paymentStatus === "paid" && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] bg-success/10 p-5">
            <p className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck className="size-5" aria-hidden="true" />
              Payment confirmed{order.receiptNumber ? ` · Receipt ${order.receiptNumber}` : ""}
            </p>
            <Button variant="outline" onClick={() => void downloadReceipt()} loading={downloading}>
              <Download className="size-4" aria-hidden="true" /> Download receipt
            </Button>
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
              {order.trackingNumber && (
                <p className="mt-3 flex items-center gap-2 text-ink">
                  <PackageCheck className="size-4 text-secondary" aria-hidden="true" />
                  {order.carrier ? `${order.carrier}: ` : "Tracking: "}
                  {order.trackingNumber}
                </p>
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
