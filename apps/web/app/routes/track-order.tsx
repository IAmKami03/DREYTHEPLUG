import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { ExternalLink, PackageSearch } from "lucide-react";
import { PAYMENT_METHOD_LABELS, trackOrderSchema, type TrackedOrder } from "@dtp/shared";
import { ProductImage } from "~/components/catalog/product-image";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { OrderProgress } from "~/components/orders/order-progress";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { Field } from "~/components/ui/field";
import { useTrackOrder } from "~/lib/account";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { formatPrice } from "~/lib/money";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Track your order",
    description: "Check the status of your Dreytheplug order with your order reference and email.",
    path: "/track-order",
  });

function Result({ order }: { order: TrackedOrder }) {
  return (
    <div className="mt-8 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Order</p>
          <h2 className="font-display text-2xl">{order.reference}</h2>
          <p className="text-sm text-muted">
            {formatPrice(order.total)} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
          </p>
        </div>
        <div className="flex gap-2">
          <PaymentBadge status={order.paymentStatus} />
          <FulfilmentBadge status={order.fulfilmentStatus} deliveryMethod={order.deliveryMethod} />
        </div>
      </div>

      <OrderProgress order={order} />

      {order.carrier && (
        <div className="rounded-[var(--radius-card)] bg-surface p-5 text-sm">
          <p className="font-semibold">
            Shipped with {order.carrier}
            {order.trackingNumber ? ` · Tracking number ${order.trackingNumber}` : ""}
          </p>
          {order.trackingUrl && (
            <a
              href={order.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              Track with the courier <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
      )}

      <section
        aria-labelledby="tracked-items"
        className="rounded-[var(--radius-card)] border border-line bg-white p-5"
      >
        <h3 id="tracked-items" className="mb-3 text-base font-semibold">
          Items
        </h3>
        <ul className="divide-y divide-line">
          {order.items.map((l, i) => (
            <li key={i} className="flex items-center gap-3 py-3 text-sm">
              <ProductImage
                image={l.image}
                alt={l.name}
                sizes="48px"
                widths={[96]}
                className="size-12 shrink-0 rounded-lg border border-line"
              />
              <div className="min-w-0">
                <p className="font-medium">{l.name}</p>
                <p className="text-xs text-muted">
                  {[l.variantLabel, `Qty ${l.quantity}`].filter(Boolean).join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted">
        For your receipt, delivery address or to upload proof of payment, open the link in your
        order email or{" "}
        <Link
          to={`/sign-in?redirect=/order/${order.reference}`}
          className="font-semibold text-primary hover:underline"
        >
          sign in
        </Link>
        .
      </p>
    </div>
  );
}

export default function TrackOrder() {
  const [params] = useSearchParams();
  const track = useTrackOrder();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const { data, errors: fieldErrors } = parseForm(
      trackOrderSchema,
      new FormData(e.currentTarget),
    );
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await track.mutateAsync(data);
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage(msg);
    }
  }

  return (
    <Container className="max-w-3xl py-10">
      <div className="flex items-center gap-3">
        <PackageSearch className="size-8 text-secondary" aria-hidden="true" />
        <h1 className="font-display text-3xl">Track your order</h1>
      </div>
      <p className="mt-2 text-muted">
        Enter the order reference from your confirmation email (it looks like DTP-24A7K9) and the
        email you ordered with.
      </p>

      <form
        onSubmit={onSubmit}
        noValidate
        className="mt-6 grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
      >
        <Field
          label="Order reference"
          name="reference"
          defaultValue={params.get("ref") ?? ""}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="DTP-24A7K9"
          error={errors.reference}
          required
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          error={errors.email}
          required
        />
        <Button type="submit" className="sm:mt-7" loading={track.isPending}>
          Track order
        </Button>
      </form>

      {message && (
        <div className="mt-4">
          <Alert tone="error">{message}</Alert>
        </div>
      )}
      {track.data && !message && <Result order={track.data} />}
    </Container>
  );
}
