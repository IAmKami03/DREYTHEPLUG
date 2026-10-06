/** Query-string helpers for catalogue filters (comma-separated multi-values). */

export const FILTER_KEYS = ["brand", "condition", "storage", "ram", "colour"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export function getValues(params: URLSearchParams, key: string): string[] {
  return (params.get(key) ?? "").split(",").filter(Boolean);
}

/** Returns a new query string with `value` toggled in `key`, resetting to page 1. */
export function toggleValue(params: URLSearchParams, key: string, value: string): string {
  const next = new URLSearchParams(params);
  const values = new Set(getValues(params, key));
  if (values.has(value)) values.delete(value);
  else values.add(value);
  if (values.size) next.set(key, [...values].join(","));
  else next.delete(key);
  next.delete("page");
  return `?${next.toString()}`;
}

export function setParam(params: URLSearchParams, key: string, value: string | undefined): string {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  if (key !== "page") next.delete("page");
  return `?${next.toString()}`;
}

/** Clears every filter but keeps the search term and sort order. */
export function clearFilters(params: URLSearchParams): string {
  const next = new URLSearchParams();
  for (const key of ["q", "sort"]) {
    const v = params.get(key);
    if (v) next.set(key, v);
  }
  const s = next.toString();
  return s ? `?${s}` : "?";
}

export function activeFilterCount(params: URLSearchParams): number {
  return (
    FILTER_KEYS.reduce((n, k) => n + getValues(params, k).length, 0) +
    (params.get("minPrice") || params.get("maxPrice") ? 1 : 0) +
    (params.get("inStock") === "true" ? 1 : 0)
  );
}

/** The API query for a listing page: the page's own context plus the URL filters. */
export function listingApiQuery(params: URLSearchParams, context: Record<string, string>): string {
  const q = new URLSearchParams();
  const allowed = [
    "q",
    "sort",
    "page",
    "minPrice",
    "maxPrice",
    "inStock",
    "featured",
    ...FILTER_KEYS,
  ];
  for (const key of allowed) {
    const v = params.get(key);
    if (v) q.set(key, v);
  }
  for (const [k, v] of Object.entries(context)) q.set(k, v);
  return q.toString();
}
