import { cn } from "~/lib/cn";
import { formatPrice } from "~/lib/money";

interface Props {
  amount: number;
  compareAt?: number;
  /** Prefix such as "From" when variants have different prices. */
  prefix?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizes = { sm: "text-base", md: "text-lg", lg: "text-3xl" } as const;

export function Price({ amount, compareAt, prefix, size = "sm", className }: Props) {
  const onSale = compareAt !== undefined && compareAt > amount;
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-bold text-primary", sizes[size])}>
        {prefix && <span className="mr-1 text-sm font-medium text-muted">{prefix}</span>}
        {formatPrice(amount)}
      </span>
      {onSale && (
        <>
          <s className="text-sm text-muted">
            <span className="sr-only">Was </span>
            {formatPrice(compareAt)}
          </s>
          <span className="text-xs font-semibold text-success">
            Save {Math.round(((compareAt - amount) / compareAt) * 100)}%
          </span>
        </>
      )}
    </div>
  );
}
