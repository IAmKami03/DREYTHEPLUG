import { Star } from "lucide-react";
import { PRODUCT_CONDITION_LABELS, type ProductCondition } from "@dtp/shared/core";
import { cn } from "~/lib/cn";

/** Condition chip. Text is ink/primary on light fills to keep WCAG AA contrast. */
export function ConditionBadge({
  condition,
  className,
}: {
  condition: ProductCondition;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        condition === "new"
          ? "bg-primary text-white"
          : "bg-surface text-primary ring-1 ring-accent/50",
        className,
      )}
    >
      {PRODUCT_CONDITION_LABELS[condition]}
    </span>
  );
}

/** Sale tag on the text-safe brand gradient. */
export function SaleBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-brand-gradient-strong px-2.5 py-0.5 text-xs font-bold text-white",
        className,
      )}
    >
      Sale
    </span>
  );
}

export function RatingStars({
  rating,
  count,
  size = "sm",
}: {
  rating: number;
  count?: number;
  size?: "sm" | "md";
}) {
  const px = size === "sm" ? "size-3.5" : "size-5";
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex" role="img" aria-label={`Rated ${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            aria-hidden="true"
            className={cn(px, i <= Math.round(rating) ? "fill-primary text-primary" : "text-line")}
          />
        ))}
      </span>
      {count !== undefined && <span className="text-xs text-muted">({count})</span>}
    </span>
  );
}
