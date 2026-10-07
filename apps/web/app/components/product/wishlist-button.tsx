import { Heart } from "lucide-react";
import type { ProductSummary } from "@dtp/shared";
import { useToggleWishlist, useWishlist } from "~/lib/account";
import { cn } from "~/lib/cn";

/**
 * Heart toggle. "icon" sits on product cards; "full" is the labelled button on
 * the product page. Guests are sent to sign in first.
 */
export function WishlistButton({
  product,
  variant = "icon",
  className,
}: {
  product: ProductSummary;
  variant?: "icon" | "full";
  className?: string;
}) {
  const { data: list } = useWishlist();
  const { toggle } = useToggleWishlist();
  const saved = Boolean(list?.some((p) => p.id === product.id));

  const icon = (
    <Heart
      aria-hidden="true"
      className={cn("size-5", saved ? "fill-primary text-primary" : "text-ink")}
    />
  );

  if (variant === "full") {
    return (
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => toggle(product, saved)}
        className={cn(
          "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-secondary hover:bg-surface",
          className,
        )}
      >
        {icon}
        {/* One name for both states (a toggle's state is aria-pressed); the heart fills when saved. */}
        Save<span className="sr-only"> to wishlist</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Save ${product.name} to wishlist`}
      onClick={() => toggle(product, saved)}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-full bg-white/95 shadow-sm transition-colors hover:bg-surface",
        className,
      )}
    >
      {icon}
    </button>
  );
}
