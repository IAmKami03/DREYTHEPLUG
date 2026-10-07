import { Link, useNavigate, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PRODUCT_SORT_LABELS, PRODUCT_SORTS, type ProductSort } from "@dtp/shared/core";
import { setParam } from "~/lib/catalog-params";
import { cn } from "~/lib/cn";

export function SortSelect({ hasQuery }: { hasQuery: boolean }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const current =
    (params.get("sort") as ProductSort | null) ?? (hasQuery ? "relevance" : "bestselling");
  const options = PRODUCT_SORTS.filter((s) => hasQuery || s !== "relevance");
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span className="hidden sm:inline">Sort by</span>
      <select
        value={current}
        onChange={(e) =>
          navigate(setParam(params, "sort", e.target.value), { preventScrollReset: true })
        }
        className="h-10 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink"
        aria-label="Sort products"
      >
        {options.map((s) => (
          <option key={s} value={s}>
            {PRODUCT_SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Page numbers with ellipses: 1 … 4 5 6 … 12 */
export function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) out.push("…");
    out.push(p);
  });
  return out;
}

export function Pagination({ page, totalPages }: { page: number; totalPages: number }) {
  const [params] = useSearchParams();
  if (totalPages <= 1) return null;
  const href = (p: number) => setParam(params, "page", p === 1 ? undefined : String(p));
  const arrow =
    "inline-flex size-10 items-center justify-center rounded-lg border border-line hover:border-secondary hover:text-primary";
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1">
      {page > 1 && (
        <Link to={href(page - 1)} className={arrow} aria-label="Previous page">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
      )}
      {pageList(page, totalPages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-2 text-muted">
            …
          </span>
        ) : (
          <Link
            key={p}
            to={href(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              "inline-flex size-10 items-center justify-center rounded-lg text-sm font-medium",
              p === page ? "bg-primary text-white" : "hover:bg-surface hover:text-primary",
            )}
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages && (
        <Link to={href(page + 1)} className={arrow} aria-label="Next page">
          <ChevronRight className="size-5" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}
