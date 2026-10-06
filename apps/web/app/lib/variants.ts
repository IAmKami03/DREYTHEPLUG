import type { Variant } from "@dtp/shared";

export const OPTION_DIMENSIONS = ["storage", "ram", "colour"] as const;
export type Dimension = (typeof OPTION_DIMENSIONS)[number];
export type Selection = Partial<Record<Dimension, string>>;

export const DIMENSION_LABELS: Record<Dimension, string> = {
  storage: "Storage",
  ram: "RAM",
  colour: "Colour",
};

/** Dimensions this product actually varies on, with their values in first-seen order. */
export function optionsFor(variants: Variant[]): { dimension: Dimension; values: string[] }[] {
  return OPTION_DIMENSIONS.map((dimension) => ({
    dimension,
    values: [...new Set(variants.map((v) => v[dimension]).filter((x): x is string => Boolean(x)))],
  })).filter((o) => o.values.length > 0);
}

export function selectionOf(variant: Variant | undefined): Selection {
  if (!variant) return {};
  const s: Selection = {};
  for (const d of OPTION_DIMENSIONS) if (variant[d]) s[d] = variant[d];
  return s;
}

const matches = (v: Variant, s: Selection) =>
  OPTION_DIMENSIONS.every((d) => s[d] === undefined || v[d] === s[d]);

export function findVariant(variants: Variant[], selection: Selection): Variant | undefined {
  return variants.find((v) => matches(v, selection));
}

/** Default: the requested SKU, else the cheapest in-stock variant, else the first. */
export function initialVariant(variants: Variant[], sku?: string | null): Variant | undefined {
  const bySku = sku ? variants.find((v) => v.sku === sku) : undefined;
  if (bySku) return bySku;
  const price = (v: Variant) => v.salePrice ?? v.price;
  const inStock = variants.filter((v) => v.stock > 0).sort((a, b) => price(a) - price(b));
  return inStock[0] ?? variants[0];
}

/**
 * Choosing a value keeps the other choices if that combination exists;
 * otherwise it jumps to the best variant with that value (in stock first).
 */
export function choose(
  variants: Variant[],
  current: Selection,
  dimension: Dimension,
  value: string,
): Variant | undefined {
  const exact = findVariant(variants, { ...current, [dimension]: value });
  if (exact) return exact;
  const candidates = variants.filter((v) => v[dimension] === value);
  return candidates.find((v) => v.stock > 0) ?? candidates[0];
}

export type OptionState = "available" | "out_of_stock" | "unavailable";

/** How an option button should look given the other current choices. */
export function optionState(
  variants: Variant[],
  current: Selection,
  dimension: Dimension,
  value: string,
): OptionState {
  const others: Selection = { ...current, [dimension]: value };
  const exact = variants.filter((v) => matches(v, others));
  if (exact.length === 0) return "unavailable";
  return exact.some((v) => v.stock > 0) ? "available" : "out_of_stock";
}

/** "256GB / 8GB / Blue" — matches the label the API puts on orders. */
export function variantLabel(v: Pick<Variant, Dimension>): string {
  return OPTION_DIMENSIONS.map((d) => v[d])
    .filter(Boolean)
    .join(" / ");
}
