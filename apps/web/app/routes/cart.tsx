import { useEffect } from "react";
import { Link } from "react-router";
import { LoaderCircle, ShoppingCart, Trash2 } from "lucide-react";
import { MAX_LINE_QUANTITY } from "@dtp/shared/core";
import { ProductImage } from "~/components/catalog/product-image";
import { QuoteIssues } from "~/components/checkout/quote-issues";
import { Totals } from "~/components/checkout/totals";
import { QuantityStepper } from "~/components/product/add-to-cart";
import { ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { useQuote } from "~/lib/cart";
import { formatPrice } from "~/lib/money";
import { seo } from "~/lib/seo";
import { toCartItems, useCartStore } from "~/stores/cart";

export const meta = () => seo({ title: "Your cart", noindex: true });

export default function CartPage() {
  const lines = useCartStore((s) => s.lines);
  const hydrated = useCartStore((s) => s.hydrated);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const remove = useCartStore((s) => s.remove);
  const replace = useCartStore((s) => s.replace);
  const items = toCartItems(lines);
  const { data: quote, isFetching } = useQuote(items);

  // Refresh display snapshots (name, price, stock) from the server quote and
  // drop items that no longer exist.
  useEffect(() => {
    if (!quote) return;
    const byVariant = new Map(quote.lines.map((l) => [l.variantId, l]));
    const current = useCartStore.getState().lines;
    const next = current
      .filter(
        (l) =>
          byVariant.has(l.variantId) ||
          !quote.issues.some((i) => i.variantId === l.variantId && i.code === "UNAVAILABLE"),
      )
      .map((l) => {
        const q = byVariant.get(l.variantId);
        return q
          ? {
              ...l,
              name: q.name,
              slug: q.slug,
              variantLabel: q.variantLabel,
              unitPrice: q.unitPrice,
              maxQuantity: q.available,
              ...(q.image ? { image: q.image } : {}),
            }
          : l;
      });
    if (JSON.stringify(next) !== JSON.stringify(current)) replace(next);
  }, [quote, replace]);

  if (!hydrated) {
    return (
      <Container className="flex justify-center py-20">
        <LoaderCircle className="size-8 animate-spin text-primary" aria-label="Loading your cart" />
      </Container>
    );
  }

  if (lines.length === 0) {
    return (
      <Container className="max-w-xl py-20 text-center">
        <ShoppingCart className="mx-auto size-12 text-secondary" aria-hidden="true" />
        <h1 className="mt-4 font-display text-2xl">Your cart is empty</h1>
        <p className="mt-2 text-muted">Find something you love and it will show up here.</p>
        <ButtonLink to="/" className="mt-8">
          Start shopping
        </ButtonLink>
      </Container>
    );
  }

  const quoteLine = (variantId: string) => quote?.lines.find((l) => l.variantId === variantId);

  return (
    <Container className="py-8">
      <h1 className="font-display text-2xl sm:text-3xl">Your cart</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Items" className="space-y-4">
          {quote && <QuoteIssues issues={quote.issues} />}
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
            {lines.map((l) => {
              const q = quoteLine(l.variantId);
              const unit = q?.unitPrice ?? l.unitPrice;
              const soldOut = q?.available === 0;
              return (
                <li key={l.variantId} className="flex gap-4 p-4">
                  <Link to={`/product/${l.slug}`} className="shrink-0">
                    <ProductImage
                      image={l.image}
                      alt={l.name}
                      sizes="96px"
                      widths={[96, 192]}
                      className="size-20 rounded-lg border border-line sm:size-24"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/product/${l.slug}`}
                          className="font-semibold text-ink hover:text-primary"
                        >
                          {l.name || "Loading…"}
                        </Link>
                        {l.variantLabel && <p className="text-sm text-muted">{l.variantLabel}</p>}
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">
                        {formatPrice(unit * l.quantity)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {soldOut ? (
                        <p className="text-sm font-semibold text-danger">Out of stock</p>
                      ) : (
                        <QuantityStepper
                          value={l.quantity}
                          max={Math.min(q?.available ?? l.maxQuantity, MAX_LINE_QUANTITY)}
                          onChange={(n) => setQuantity(l.variantId, n)}
                          label={`Quantity of ${l.name}`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => remove(l.variantId)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden="true" /> Remove
                      </button>
                    </div>
                    {l.quantity > 1 && (
                      <p className="text-xs text-muted">{formatPrice(unit)} each</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside
          aria-label="Order summary"
          className="h-fit rounded-[var(--radius-card)] border border-line bg-white p-5 lg:sticky lg:top-40"
        >
          <h2 className="mb-4 text-base font-semibold">Summary</h2>
          {quote ? (
            <Totals
              subtotal={quote.subtotal}
              discount={quote.discount}
              total={quote.subtotal - quote.discount}
              totalLabel="Total before delivery"
            />
          ) : (
            <p className="text-sm text-muted">Calculating…</p>
          )}
          <ButtonLink
            to="/checkout"
            variant="gradient"
            size="lg"
            className="mt-5 w-full"
            aria-disabled={!quote || quote.lines.every((l) => l.available === 0) || undefined}
          >
            Checkout{isFetching && "…"}
          </ButtonLink>
          <p className="mt-3 text-center text-xs text-muted">
            Delivery and discount codes are added at checkout.
          </p>
        </aside>
      </div>
    </Container>
  );
}
