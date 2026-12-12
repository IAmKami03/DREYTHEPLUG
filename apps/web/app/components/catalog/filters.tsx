import { Form, Link, useSearchParams } from "react-router";
import { Check } from "lucide-react";
import type { FacetValue, ProductFacets } from "@dtp/shared";
import {
  activeFilterCount,
  clearFilters,
  getValues,
  setParam,
  toggleValue,
} from "~/lib/catalog-params";
import { cn } from "~/lib/cn";
import { formatPrice } from "~/lib/money";
import { Button } from "../ui/button";

/**
 * Filters are plain links, so they work without JavaScript. rel="nofollow"
 * stops search engines crawling every filter combination; listing pages also
 * set a canonical URL without filters.
 */
function FacetGroup({
  title,
  param,
  values,
}: {
  title: string;
  param: string;
  values: FacetValue[];
}) {
  const [params] = useSearchParams();
  if (values.length === 0) return null;
  const selected = new Set(getValues(params, param));
  return (
    <fieldset className="border-b border-line py-4">
      <legend className="mb-2 text-sm font-semibold text-ink">{title}</legend>
      <ul className="space-y-1">
        {values.map((v) => {
          const checked = selected.has(v.value);
          return (
            <li key={v.value}>
              <Link
                to={toggleValue(params, param, v.value)}
                rel="nofollow"
                preventScrollReset
                role="checkbox"
                aria-checked={checked}
                className="group flex items-center gap-2.5 rounded-lg py-1.5 text-sm hover:text-primary"
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                    checked
                      ? "border-secondary bg-secondary-solid text-white"
                      : "border-line bg-card group-hover:border-secondary",
                  )}
                  aria-hidden="true"
                >
                  {checked && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="flex-1">{v.label}</span>
                <span className="text-xs text-muted">{v.count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function PriceFilter({ price }: { price: ProductFacets["price"] }) {
  const [params] = useSearchParams();
  if (!price) return null;
  const keep = [...params.entries()].filter(([k]) => !["minPrice", "maxPrice", "page"].includes(k));
  return (
    <fieldset className="border-b border-line py-4">
      <legend className="mb-2 text-sm font-semibold text-ink">Price</legend>
      <p className="mb-2 text-xs text-muted">
        {formatPrice(price.min)} – {formatPrice(price.max)}
      </p>
      <Form method="get" preventScrollReset className="flex items-end gap-2">
        {keep.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <label className="flex-1 text-xs text-muted">
          Min (₦)
          <input
            type="number"
            name="minPrice"
            min={0}
            inputMode="numeric"
            defaultValue={params.get("minPrice") ?? ""}
            className="mt-1 h-10 w-full rounded-lg border border-line px-2 text-sm text-ink"
          />
        </label>
        <label className="flex-1 text-xs text-muted">
          Max (₦)
          <input
            type="number"
            name="maxPrice"
            min={0}
            inputMode="numeric"
            defaultValue={params.get("maxPrice") ?? ""}
            className="mt-1 h-10 w-full rounded-lg border border-line px-2 text-sm text-ink"
          />
        </label>
        <Button type="submit" size="sm" variant="outline" className="h-10">
          Go
        </Button>
      </Form>
    </fieldset>
  );
}

export function Filters({ facets, hide = [] }: { facets: ProductFacets; hide?: string[] }) {
  const [params] = useSearchParams();
  const count = activeFilterCount(params);
  const inStock = params.get("inStock") === "true";
  return (
    <div>
      <div className="flex items-center justify-between pb-2">
        <h2 className="text-base font-semibold">Filters</h2>
        {count > 0 && (
          <Link
            to={clearFilters(params)}
            rel="nofollow"
            className="text-sm font-medium text-primary hover:underline"
          >
            Clear all ({count})
          </Link>
        )}
      </div>
      <div className="border-b border-line py-4">
        <Link
          to={setParam(params, "inStock", inStock ? undefined : "true")}
          rel="nofollow"
          preventScrollReset
          role="checkbox"
          aria-checked={inStock}
          className="flex items-center gap-2.5 text-sm hover:text-primary"
        >
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-md border",
              inStock ? "border-secondary bg-secondary-solid text-white" : "border-line bg-card",
            )}
            aria-hidden="true"
          >
            {inStock && <Check className="size-3.5" strokeWidth={3} />}
          </span>
          In stock only
        </Link>
      </div>
      {!hide.includes("brand") && <FacetGroup title="Brand" param="brand" values={facets.brands} />}
      <PriceFilter price={facets.price} />
      <FacetGroup title="Condition" param="condition" values={facets.conditions} />
      <FacetGroup title="Storage" param="storage" values={facets.storage} />
      <FacetGroup title="RAM" param="ram" values={facets.ram} />
      <FacetGroup title="Colour" param="colour" values={facets.colours} />
    </div>
  );
}
