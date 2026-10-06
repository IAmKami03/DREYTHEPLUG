import { z } from "zod";
import { PRODUCT_CONDITIONS, type ProductCondition } from "./enums.js";
import type { MinorUnits } from "./money.js";

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_SORTS = [
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "bestselling",
  "rating",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  relevance: "Best match",
  newest: "Newest",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
  bestselling: "Bestselling",
  rating: "Top rated",
};

export const MAX_PAGE_SIZE = 48;
export const DEFAULT_PAGE_SIZE = 24;

/** URL-safe lowercase slug: "iphone-15-pro-max". */
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes only");

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

const httpsUrl = z.url({ protocol: /^https$/, error: "Use an https:// image URL" }).max(500);

export const imageSchema = z.object({
  url: httpsUrl,
  publicId: z.string().max(200).optional(),
  alt: z.string().trim().max(160).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type ProductImage = z.infer<typeof imageSchema>;

/** Money input in minor units (kobo). */
const minorUnits = z.number({ error: "Enter a price" }).int().min(0).max(10_000_000_000);

const optionalLabel = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((v) => (v ? v : undefined));

export const variantInputSchema = z
  .object({
    id: objectIdSchema.optional(),
    sku: z
      .string({ error: "Enter a SKU" })
      .trim()
      .toUpperCase()
      .min(2, "Enter a SKU")
      .max(60)
      .regex(/^[A-Z0-9][A-Z0-9-_.]*$/, "Use letters, numbers, dashes, dots or underscores"),
    storage: optionalLabel,
    ram: optionalLabel,
    colour: optionalLabel,
    price: minorUnits,
    salePrice: minorUnits.optional(),
    stock: z.number({ error: "Enter stock" }).int().min(0).max(100_000),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.salePrice === undefined || v.salePrice < v.price, {
    path: ["salePrice"],
    message: "Sale price must be lower than the regular price",
  });
export type VariantInput = z.input<typeof variantInputSchema>;

export const specEntrySchema = z.object({
  key: z.string().trim().min(1, "Enter a name").max(60),
  value: z.string().trim().min(1, "Enter a value").max(300),
});

export const productInputSchema = z
  .object({
    name: z.string({ error: "Enter a name" }).trim().min(2, "Enter a name").max(140),
    slug: slugSchema.optional(),
    brand: objectIdSchema,
    category: objectIdSchema,
    condition: z.enum(PRODUCT_CONDITIONS),
    warranty: z.string().trim().max(80).default(""),
    shortDescription: z.string().trim().max(300).default(""),
    description: z.string().trim().max(10_000).default(""),
    images: z.array(imageSchema).max(12).default([]),
    specs: z.array(specEntrySchema).max(60).default([]),
    variants: z.array(variantInputSchema).min(1, "Add at least one variant").max(50),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30).default([]),
    featured: z.boolean().default(false),
    status: z.enum(PRODUCT_STATUSES).default("draft"),
  })
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.variants.forEach((v, i) => {
      if (seen.has(v.sku)) {
        ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: "SKU is repeated" });
      }
      seen.add(v.sku);
    });
    const keys = new Set<string>();
    p.specs.forEach((s, i) => {
      const k = s.key.toLowerCase();
      if (keys.has(k)) {
        ctx.addIssue({ code: "custom", path: ["specs", i, "key"], message: "Spec is repeated" });
      }
      keys.add(k);
    });
  });
export type ProductInput = z.input<typeof productInputSchema>;
export type ProductInputParsed = z.output<typeof productInputSchema>;

export const taxonomyInputSchema = z.object({
  name: z.string({ error: "Enter a name" }).trim().min(2, "Enter a name").max(60),
  slug: slugSchema.optional(),
  description: z.string().trim().max(500).default(""),
  image: imageSchema.optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});
export type TaxonomyInput = z.input<typeof taxonomyInputSchema>;

/** Comma-separated list in a query string -> string[] */
const csvList = z
  .string()
  .max(500)
  .optional()
  .transform((v) =>
    v
      ? v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20)
      : [],
  );

/** Prices in the URL are in major units (naira) for readability. */
const majorPrice = z.coerce
  .number()
  .min(0)
  .max(100_000_000)
  .optional()
  .transform((v) => (v === undefined ? undefined : Math.round(v * 100)));

export const productListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: slugSchema.optional(),
  brand: csvList,
  condition: csvList.pipe(z.array(z.enum(PRODUCT_CONDITIONS))),
  storage: csvList,
  ram: csvList,
  colour: csvList,
  minPrice: majorPrice,
  maxPrice: majorPrice,
  inStock: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  featured: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  sort: z.enum(PRODUCT_SORTS).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type ProductListQuery = z.output<typeof productListQuerySchema>;

export const reviewInputSchema = z.object({
  rating: z.number({ error: "Choose a rating" }).int().min(1).max(5),
  title: z.string().trim().max(100).default(""),
  body: z
    .string({ error: "Write a short review" })
    .trim()
    .min(10, "Write at least 10 characters")
    .max(2000),
});
export type ReviewInput = z.input<typeof reviewInputSchema>;

/* ---------- Response shapes ---------- */

export interface TaxonomyRef {
  id: string;
  name: string;
  slug: string;
}

export interface Category extends TaxonomyRef {
  description: string;
  image?: ProductImage;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
}
export type Brand = Category;

export interface Variant {
  id: string;
  sku: string;
  storage?: string;
  ram?: string;
  colour?: string;
  price: MinorUnits;
  salePrice?: MinorUnits;
  stock: number;
  isActive: boolean;
}

export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  brand: TaxonomyRef;
  category: TaxonomyRef;
  condition: ProductCondition;
  image?: ProductImage;
  minPrice: MinorUnits;
  /** Lowest regular price, shown struck-through when on sale. */
  compareAtPrice?: MinorUnits;
  inStock: boolean;
  featured: boolean;
  ratingAvg: number;
  ratingCount: number;
}

export interface ProductDetail extends Omit<ProductSummary, "image"> {
  shortDescription: string;
  description: string;
  warranty: string;
  images: ProductImage[];
  specs: { key: string; value: string }[];
  variants: Variant[];
  tags: string[];
  updatedAt: string;
}

export interface AdminProduct extends ProductDetail {
  status: ProductStatus;
  totalStock: number;
  createdAt: string;
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
}

export interface ProductFacets {
  brands: FacetValue[];
  conditions: FacetValue[];
  storage: FacetValue[];
  ram: FacetValue[];
  colours: FacetValue[];
  price: { min: MinorUnits; max: MinorUnits } | null;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductListResponse extends Paginated<ProductSummary> {
  facets: ProductFacets;
}

export interface Review {
  id: string;
  userName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface SuggestResponse {
  products: Pick<ProductSummary, "id" | "slug" | "name" | "image" | "minPrice">[];
  categories: TaxonomyRef[];
  brands: TaxonomyRef[];
}

export interface HomeResponse {
  featured: ProductSummary[];
  newArrivals: ProductSummary[];
  bestsellers: ProductSummary[];
  categories: Category[];
  brands: Brand[];
}
