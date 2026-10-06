import { TriangleAlert } from "lucide-react";
import type { QuoteIssue } from "@dtp/shared";

/** Explains stock or price changes the server found in the cart. */
export function QuoteIssues({
  issues,
  ignore = [],
}: {
  issues: QuoteIssue[];
  ignore?: QuoteIssue["code"][];
}) {
  const shown = issues.filter((i) => !ignore.includes(i.code));
  if (shown.length === 0) return null;
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-xl border border-warning/40 bg-white px-4 py-3 text-sm text-ink"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <ul className="space-y-1">
        {shown.map((i, n) => (
          <li key={`${i.code}-${i.variantId ?? n}`}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}
