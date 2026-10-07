import { useState } from "react";
import { Link } from "react-router";
import { CircleCheck, Minus, Plus, ShoppingCart } from "lucide-react";
import type { ProductDetail, Variant } from "@dtp/shared";
import { MAX_LINE_QUANTITY } from "@dtp/shared/core";
import { trackAddToCart } from "~/lib/analytics";
import { site } from "~/lib/site";
import { variantLabel } from "~/lib/variants";
import { useCartStore } from "~/stores/cart";
import { Button } from "../ui/button";

export function QuantityStepper({
  value,
  max,
  onChange,
  label,
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const btn =
    "inline-flex size-10 items-center justify-center text-ink hover:bg-surface disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      className="inline-flex h-11 items-center overflow-hidden rounded-xl border border-line"
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label="Decrease quantity"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <span className="w-10 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="Increase quantity"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function AddToCart({
  product,
  variant,
}: {
  product: ProductDetail;
  variant: Variant | undefined;
}) {
  const add = useCartStore((s) => s.add);
  const inCart = useCartStore(
    (s) => s.lines.find((l) => l.variantId === variant?.id)?.quantity ?? 0,
  );
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState<string | null>(null);

  const max = variant ? Math.max(0, Math.min(variant.stock, MAX_LINE_QUANTITY) - inCart) : 0;
  const soldOut = !variant || variant.stock <= 0;

  function onAdd() {
    if (!variant || max <= 0) return;
    trackAddToCart(
      {
        id: product.id,
        name: product.name,
        brand: product.brand.name,
        category: product.category.name,
        variant: variantLabel(variant),
        price: variant.salePrice ?? variant.price,
        quantity: Math.min(quantity, max),
      },
      site.currency,
    );
    add({
      productId: product.id,
      variantId: variant.id,
      quantity: Math.min(quantity, max),
      name: product.name,
      slug: product.slug,
      variantLabel: variantLabel(variant),
      ...(product.images[0] ? { image: product.images[0] } : {}),
      unitPrice: variant.salePrice ?? variant.price,
      maxQuantity: variant.stock,
    });
    setAdded(`${Math.min(quantity, max)} × ${product.name} added to your cart.`);
    setQuantity(1);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {!soldOut && max > 0 && (
          <QuantityStepper
            value={Math.min(quantity, max)}
            max={max}
            onChange={setQuantity}
            label="Quantity"
          />
        )}
        <Button size="lg" className="flex-1" onClick={onAdd} disabled={soldOut || max <= 0}>
          <ShoppingCart className="size-5" aria-hidden="true" />
          {soldOut ? "Out of stock" : max <= 0 ? "Maximum in cart" : "Add to cart"}
        </Button>
      </div>
      <div role="status" aria-live="polite">
        {added && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-surface px-4 py-3 text-sm">
            <CircleCheck className="size-4 text-success" aria-hidden="true" />
            <span className="flex-1">{added}</span>
            <Link to="/cart" className="font-semibold text-primary hover:underline">
              View cart
            </Link>
            <Link to="/checkout" className="font-semibold text-primary hover:underline">
              Checkout
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
