import type { PipelineStage, QueryFilter } from "mongoose";
import {
  PRODUCT_CONDITION_LABELS,
  type FacetValue,
  type HomeResponse,
  type ProductCondition,
  type ProductDetail,
  type ProductFacets,
  type ProductListQuery,
  type ProductListResponse,
  type ProductSort,
  type ProductSummary,
  type SuggestResponse,
} from "@dtp/shared";
import { notFound } from "../../lib/errors.js";
import { type LeanProduct, toDetail, toSummary } from "./mappers.js";
import { type Product, ProductModel } from "./product.model.js";
import { escapeRegex, searchStages, suggestStages } from "./search.js";
import { BrandModel, CategoryModel, toTaxonomy } from "./taxonomy.models.js";

/** Fields needed for product cards; keeps list payloads small. */
export const SUMMARY_PROJECTION = {
  slug: 1,
  name: 1,
  brand: 1,
  brandName: 1,
  brandSlug: 1,
  category: 1,
  categoryName: 1,
  categorySlug: 1,
  condition: 1,
  images: { $slice: ["$images", 1] },
  minPrice: 1,
  compareAtPrice: 1,
  totalStock: 1,
  featured: 1,
  ratingAvg: 1,
  ratingCount: 1,
  score: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

/** Storefront scope: what a page is "about" (category/brand/search), before attribute filters. */
function contextMatch(query: ProductListQuery): QueryFilter<Product> {
  const match: QueryFilter<Product> = { status: "active" };
  if (query.category) match.categorySlug = query.category;
  if (query.featured) match.$or = [{ featured: true }, { onSale: true }];
  return match;
}

/** Attribute filters the customer toggles in the sidebar. */
function attributeMatch(query: ProductListQuery): QueryFilter<Product> {
  const match: QueryFilter<Product> = {};
  if (query.brand.length) match.brandSlug = { $in: query.brand };
  if (query.condition.length) match.condition = { $in: query.condition };
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    match.minPrice = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }
  if (query.inStock) match.totalStock = { $gt: 0 };
  // One variant must satisfy all chosen variant options together.
  const variant: Record<string, unknown> = {};
  if (query.storage.length) variant.storage = { $in: query.storage };
  if (query.ram.length) variant.ram = { $in: query.ram };
  if (query.colour.length) variant.colour = { $in: query.colour };
  if (Object.keys(variant).length) {
    match.variants = { $elemMatch: { isActive: true, ...variant } };
  }
  return match;
}

function sortStage(sort: ProductSort | undefined, hasQuery: boolean): Record<string, 1 | -1> {
  switch (sort ?? (hasQuery ? "relevance" : "bestselling")) {
    case "newest":
      return { createdAt: -1, _id: 1 };
    case "price_asc":
      return { minPrice: 1, _id: 1 };
    case "price_desc":
      return { minPrice: -1, _id: 1 };
    case "rating":
      return { ratingAvg: -1, ratingCount: -1, _id: 1 };
    case "bestselling":
      return { salesCount: -1, featured: -1, createdAt: -1, _id: 1 };
    case "relevance":
    default:
      return hasQuery ? { score: -1, _id: 1 } : { featured: -1, salesCount: -1, _id: 1 };
  }
}

function basePipeline(query: ProductListQuery): PipelineStage[] {
  const stages: PipelineStage[] = query.q ? searchStages(query.q) : [];
  stages.push({ $match: contextMatch(query) });
  return stages;
}

function toFacetValues(
  rows: { _id: string | null; count: number; label?: string }[],
  labels?: Record<string, string>,
): FacetValue[] {
  return rows
    .filter((r): r is { _id: string; count: number; label?: string } => Boolean(r._id))
    .map((r) => ({ value: r._id, label: labels?.[r._id] ?? r.label ?? r._id, count: r.count }));
}

/** Natural sort so "64GB" < "128GB" < "1TB". */
function sizeRank(label: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*(TB|GB|MB)?/i.exec(label);
  if (!m) return Number.MAX_SAFE_INTEGER;
  const n = Number(m[1]);
  const unit = (m[2] ?? "GB").toUpperCase();
  return unit === "TB" ? n * 1024 : unit === "MB" ? n / 1024 : n;
}
const bySize = (a: FacetValue, b: FacetValue) => sizeRank(a.value) - sizeRank(b.value);

async function facetsFor(query: ProductListQuery): Promise<ProductFacets> {
  const variantFacet = (
    field: "storage" | "ram" | "colour",
  ): PipelineStage.FacetPipelineStage[] => [
    { $unwind: "$variants" },
    { $match: { "variants.isActive": true, [`variants.${field}`]: { $nin: [null, ""] } } },
    // Count products, not variants.
    { $group: { _id: { v: `$variants.${field}`, p: "$_id" } } },
    { $group: { _id: "$_id.v", count: { $sum: 1 } } },
  ];

  const [result] = await ProductModel.aggregate<{
    brands: { _id: string; label: string; count: number }[];
    conditions: { _id: string; count: number }[];
    storage: { _id: string; count: number }[];
    ram: { _id: string; count: number }[];
    colours: { _id: string; count: number }[];
    price: { min: number; max: number }[];
  }>([
    ...basePipeline(query),
    {
      $facet: {
        brands: [
          { $group: { _id: "$brandSlug", label: { $first: "$brandName" }, count: { $sum: 1 } } },
          { $sort: { label: 1 } },
        ],
        conditions: [{ $group: { _id: "$condition", count: { $sum: 1 } } }],
        storage: variantFacet("storage"),
        ram: variantFacet("ram"),
        colours: [...variantFacet("colour"), { $sort: { _id: 1 } }],
        price: [{ $group: { _id: null, min: { $min: "$minPrice" }, max: { $max: "$minPrice" } } }],
      },
    },
  ]);

  const conditionOrder = Object.keys(PRODUCT_CONDITION_LABELS);
  return {
    brands: toFacetValues(result?.brands ?? []),
    conditions: toFacetValues(result?.conditions ?? [], PRODUCT_CONDITION_LABELS).sort(
      (a, b) => conditionOrder.indexOf(a.value) - conditionOrder.indexOf(b.value),
    ),
    storage: toFacetValues(result?.storage ?? []).sort(bySize),
    ram: toFacetValues(result?.ram ?? []).sort(bySize),
    colours: toFacetValues(result?.colours ?? []),
    price: result?.price[0] ? { min: result.price[0].min, max: result.price[0].max } : null,
  };
}

export async function listProducts(query: ProductListQuery): Promise<ProductListResponse> {
  const { page, limit } = query;
  const [rows, facets] = await Promise.all([
    ProductModel.aggregate<{ items: LeanProduct[]; total: { n: number }[] }>([
      ...basePipeline(query),
      { $match: attributeMatch(query) },
      {
        $facet: {
          items: [
            { $sort: sortStage(query.sort, Boolean(query.q)) },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            { $project: SUMMARY_PROJECTION },
          ],
          total: [{ $count: "n" }],
        },
      },
    ]),
    facetsFor(query),
  ]);
  const total = rows[0]?.total[0]?.n ?? 0;
  return {
    items: (rows[0]?.items ?? []).map(toSummary),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    facets,
  };
}

export async function getProductBySlug(
  slug: string,
): Promise<{ product: ProductDetail; related: ProductSummary[] }> {
  const doc = await ProductModel.findOne({ slug, status: "active" }).lean<LeanProduct>();
  if (!doc) throw notFound("Product not found");

  // Same category first, preferring the same brand, then bestsellers.
  const related = await ProductModel.aggregate<LeanProduct>([
    { $match: { status: "active", categorySlug: doc.categorySlug, _id: { $ne: doc._id } } },
    { $addFields: { sameBrand: { $eq: ["$brandSlug", doc.brandSlug] } } },
    { $sort: { sameBrand: -1, salesCount: -1, _id: 1 } },
    { $limit: 8 },
    { $project: SUMMARY_PROJECTION },
  ]);

  return { product: toDetail(doc), related: related.map(toSummary) };
}

export async function suggest(q: string): Promise<SuggestResponse> {
  const re = new RegExp(`(^|\\s)${escapeRegex(q)}`, "i");
  const [products, categories, brands] = await Promise.all([
    ProductModel.aggregate<LeanProduct>([
      ...suggestStages(q),
      { $match: { status: "active" } },
      { $limit: 6 },
      { $project: SUMMARY_PROJECTION },
    ]),
    CategoryModel.find({ isActive: true, name: re }).limit(3),
    BrandModel.find({ isActive: true, name: re }).limit(3),
  ]);
  return {
    products: products.map((p) => {
      const s = toSummary(p);
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        minPrice: s.minPrice,
        ...(s.image ? { image: s.image } : {}),
      };
    }),
    categories: categories.map((c) => ({ id: c._id.toString(), name: c.name, slug: c.slug })),
    brands: brands.map((b) => ({ id: b._id.toString(), name: b.name, slug: b.slug })),
  };
}

async function summaries(match: QueryFilter<Product>, sort: Record<string, 1 | -1>, limit: number) {
  const docs = await ProductModel.aggregate<LeanProduct>([
    { $match: { status: "active", ...match } },
    { $sort: sort },
    { $limit: limit },
    { $project: SUMMARY_PROJECTION },
  ]);
  return docs.map(toSummary);
}

/** Counts active products per category/brand slug. */
async function countBy(field: "categorySlug" | "brandSlug"): Promise<Map<string, number>> {
  const rows = await ProductModel.aggregate<{ _id: string; n: number }>([
    { $match: { status: "active" } },
    { $group: { _id: `$${field}`, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.n]));
}

export async function listCategories() {
  const [docs, counts] = await Promise.all([
    CategoryModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }),
    countBy("categorySlug"),
  ]);
  return docs.map((d) => toTaxonomy(d, counts.get(d.slug) ?? 0));
}

export async function listBrands() {
  const [docs, counts] = await Promise.all([
    BrandModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }),
    countBy("brandSlug"),
  ]);
  // Hide brands with nothing to buy.
  return docs.map((d) => toTaxonomy(d, counts.get(d.slug) ?? 0)).filter((b) => b.productCount);
}

export async function getCategory(slug: string) {
  const doc = await CategoryModel.findOne({ slug, isActive: true });
  if (!doc) throw notFound("Category not found");
  return toTaxonomy(doc);
}

export async function getBrand(slug: string) {
  const doc = await BrandModel.findOne({ slug, isActive: true });
  if (!doc) throw notFound("Brand not found");
  return toTaxonomy(doc);
}

export async function getHome(): Promise<HomeResponse> {
  const [featured, newArrivals, bestsellers, categories, brands] = await Promise.all([
    summaries(
      { $or: [{ featured: true }, { onSale: true }] },
      { featured: -1, salesCount: -1, _id: 1 },
      8,
    ),
    summaries({}, { createdAt: -1, _id: 1 }, 8),
    summaries({}, { salesCount: -1, _id: 1 }, 8),
    listCategories(),
    listBrands(),
  ]);
  return { featured, newArrivals, bestsellers, categories, brands };
}

/** Lightweight list for sitemap.xml. */
export async function sitemapEntries() {
  const [products, categories, brands] = await Promise.all([
    ProductModel.find({ status: "active" }, { slug: 1, updatedAt: 1 }).lean(),
    CategoryModel.find({ isActive: true }, { slug: 1, updatedAt: 1 }).lean(),
    listBrands(),
  ]);
  return {
    products: products.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt.toISOString() })),
    categories: categories.map((c) => ({ slug: c.slug, updatedAt: c.updatedAt.toISOString() })),
    brands: brands.map((b) => ({ slug: b.slug })),
  };
}

export const conditionLabel = (c: ProductCondition) => PRODUCT_CONDITION_LABELS[c];
