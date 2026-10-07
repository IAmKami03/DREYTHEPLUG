import type { ReactNode } from "react";
import { Link, useNavigation, useSearchParams } from "react-router";
import { SearchX, SlidersHorizontal } from "lucide-react";
import type { ProductListResponse } from "@dtp/shared";
import { activeFilterCount, clearFilters } from "~/lib/catalog-params";
import { cn } from "~/lib/cn";
import { Container } from "../ui/container";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";
import { Filters } from "./filters";
import { ProductGrid } from "./product-card";
import { Pagination, SortSelect } from "./sort-and-pages";

interface Props {
  title: string;
  description?: string;
  breadcrumbs: Crumb[];
  data: ProductListResponse;
  hasQuery?: boolean;
  hideFacets?: string[];
  emptyMessage?: ReactNode;
}

export function ListingPage({
  title,
  description,
  breadcrumbs,
  data,
  hasQuery = false,
  hideFacets,
  emptyMessage,
}: Props) {
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const filtersActive = activeFilterCount(params);
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === breadcrumbs.at(-1)?.path;

  return (
    <Container className="py-6 sm:py-8">
      <Breadcrumbs items={breadcrumbs} />
      <header className="mt-4 mb-6">
        <h1 className="font-display text-2xl sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-muted">{description}</p>}
      </header>

      <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8">
        {/* Mobile: collapsible filters (works without JavaScript). */}
        <details className="mb-4 rounded-xl border border-line lg:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold">
            <SlidersHorizontal className="size-4 text-secondary" aria-hidden="true" />
            Filters{filtersActive > 0 && ` (${filtersActive})`}
          </summary>
          <div className="border-t border-line px-4">
            <Filters facets={data.facets} hide={hideFacets} />
          </div>
        </details>
        <aside className="hidden lg:block" aria-label="Filters">
          <Filters facets={data.facets} hide={hideFacets} />
        </aside>

        <section aria-label="Products" aria-busy={loading || undefined}>
          <div className="mb-4 flex items-center justify-between gap-4">
            <p className="text-sm text-muted" role="status">
              {data.total} {data.total === 1 ? "product" : "products"}
            </p>
            <SortSelect hasQuery={hasQuery} />
          </div>

          {data.items.length > 0 ? (
            <div className={cn("transition-opacity", loading && "opacity-60")}>
              <ProductGrid products={data.items} priorityCount={4} headingLevel={2} />
              <Pagination page={data.page} totalPages={data.totalPages} />
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-[var(--radius-card)] bg-surface px-6 py-16 text-center">
              <SearchX className="size-10 text-secondary" aria-hidden="true" />
              <p className="mt-4 font-semibold">
                {emptyMessage ?? "No products match these filters."}
              </p>
              {filtersActive > 0 && (
                <Link
                  to={clearFilters(params)}
                  className="mt-3 text-sm font-medium text-primary hover:underline"
                >
                  Clear filters
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </Container>
  );
}
