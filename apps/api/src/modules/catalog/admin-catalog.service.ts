import type { QueryFilter } from "mongoose";
import {
  slugify,
  type AdminProduct,
  type Category,
  type Paginated,
  type ProductInputParsed,
  type ProductStatus,
  type TaxonomyInput,
} from "@dtp/shared";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { type LeanProduct, toAdminProduct } from "./mappers.js";
import { type Product, ProductModel } from "./product.model.js";
import { escapeRegex } from "./search.js";
import { BrandModel, CategoryModel, toTaxonomy } from "./taxonomy.models.js";

type TaxonomyModel = typeof CategoryModel | typeof BrandModel;

/** Finds a free slug: "iphone-15", then "iphone-15-2", "iphone-15-3"… */
async function uniqueSlug(
  model: { exists(filter: object): Promise<unknown> },
  base: string,
  excludeId?: string,
): Promise<string> {
  const root = slugify(base) || "item";
  for (let i = 1; i < 500; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const taken = await model.exists({
      slug: candidate,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    });
    if (!taken) return candidate;
  }
  throw conflict("Could not generate a unique slug; please set one manually.");
}

/* ---------------- Products ---------------- */

export interface AdminProductQuery {
  q?: string;
  status?: ProductStatus;
  category?: string;
  page: number;
  limit: number;
}

export async function adminListProducts(
  query: AdminProductQuery,
): Promise<Paginated<AdminProduct>> {
  const filter: QueryFilter<Product> = {};
  if (query.status) filter.status = query.status;
  if (query.category) filter.categorySlug = query.category;
  if (query.q) {
    const re = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ name: re }, { brandName: re }, { "variants.sku": re }, { slug: re }];
  }
  const [docs, total] = await Promise.all([
    ProductModel.find(filter)
      .sort({ updatedAt: -1, _id: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<LeanProduct[]>(),
    ProductModel.countDocuments(filter),
  ]);
  return {
    items: docs.map(toAdminProduct),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function adminGetProduct(id: string): Promise<AdminProduct> {
  const doc = await ProductModel.findById(id).lean<LeanProduct>();
  if (!doc) throw notFound("Product not found");
  return toAdminProduct(doc);
}

async function resolveTaxonomy(input: ProductInputParsed) {
  const [brand, category] = await Promise.all([
    BrandModel.findById(input.brand),
    CategoryModel.findById(input.category),
  ]);
  const fields: Record<string, string> = {};
  if (!brand) fields.brand = "Choose a brand";
  if (!category) fields.category = "Choose a category";
  if (!brand || !category) throw badRequest("Please check the highlighted fields.", fields);
  return { brand, category };
}

async function assertSkusFree(input: ProductInputParsed, excludeId?: string) {
  const skus = input.variants.map((v) => v.sku);
  const clash = await ProductModel.findOne(
    { "variants.sku": { $in: skus }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) },
    { name: 1, "variants.sku": 1 },
  ).lean<{ name: string; variants: { sku: string }[] }>();
  if (clash) {
    const used = clash.variants.map((v) => v.sku).find((s) => skus.includes(s));
    const index = input.variants.findIndex((v) => v.sku === used);
    throw conflict(`SKU ${used} is already used by "${clash.name}".`, {
      [`variants.${index}.sku`]: `Already used by "${clash.name}"`,
    });
  }
}

function applyInput(
  doc: InstanceType<typeof ProductModel>,
  input: ProductInputParsed,
  taxonomy: Awaited<ReturnType<typeof resolveTaxonomy>>,
) {
  doc.set({
    name: input.name,
    brand: taxonomy.brand._id,
    brandName: taxonomy.brand.name,
    brandSlug: taxonomy.brand.slug,
    category: taxonomy.category._id,
    categoryName: taxonomy.category.name,
    categorySlug: taxonomy.category.slug,
    condition: input.condition,
    warranty: input.warranty,
    shortDescription: input.shortDescription,
    description: input.description,
    images: input.images,
    specs: input.specs,
    // Keeping the variant _id stable matters: carts and orders reference it.
    variants: input.variants.map(({ id, ...v }) => (id ? { _id: id, ...v } : v)),
    tags: [...new Set(input.tags)],
    featured: input.featured,
    status: input.status,
  });
}

export async function createProduct(input: ProductInputParsed): Promise<AdminProduct> {
  const taxonomy = await resolveTaxonomy(input);
  await assertSkusFree(input);
  const slug = input.slug
    ? await ensureSlugFree(input.slug)
    : await uniqueSlug(ProductModel, input.name);
  const doc = new ProductModel({ slug });
  applyInput(doc, input, taxonomy);
  await doc.save();
  return toAdminProduct(doc.toObject() as unknown as LeanProduct);
}

async function ensureSlugFree(slug: string, excludeId?: string) {
  const taken = await ProductModel.exists({
    slug,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });
  if (taken)
    throw conflict("That URL slug is already used.", { slug: "Already used by another product" });
  return slug;
}

export async function updateProduct(id: string, input: ProductInputParsed): Promise<AdminProduct> {
  const doc = await ProductModel.findById(id);
  if (!doc) throw notFound("Product not found");
  const taxonomy = await resolveTaxonomy(input);
  await assertSkusFree(input, id);
  if (input.slug && input.slug !== doc.slug) doc.slug = await ensureSlugFree(input.slug, id);
  applyInput(doc, input, taxonomy);
  await doc.save();
  return toAdminProduct(doc.toObject() as unknown as LeanProduct);
}

export async function setProductStatus(id: string, status: ProductStatus): Promise<AdminProduct> {
  const doc = await ProductModel.findById(id);
  if (!doc) throw notFound("Product not found");
  doc.status = status;
  await doc.save();
  return toAdminProduct(doc.toObject() as unknown as LeanProduct);
}

/* ---------------- Categories & brands ---------------- */

export async function listTaxonomy(model: TaxonomyModel): Promise<Category[]> {
  const field = model === CategoryModel ? "categorySlug" : "brandSlug";
  const [docs, counts] = await Promise.all([
    model.find().sort({ sortOrder: 1, name: 1 }),
    ProductModel.aggregate<{ _id: string; n: number }>([
      { $match: { status: { $ne: "archived" } } },
      { $group: { _id: `$${field}`, n: { $sum: 1 } } },
    ]),
  ]);
  const byslug = new Map(counts.map((c) => [c._id, c.n]));
  return docs.map((d) => toTaxonomy(d, byslug.get(d.slug) ?? 0));
}

export async function createTaxonomy(
  model: TaxonomyModel,
  input: TaxonomyInput,
): Promise<Category> {
  const slug = input.slug ?? (await uniqueSlug(model, input.name));
  if (input.slug && (await model.exists({ slug }))) {
    throw conflict("That slug is already used.", { slug: "Already used" });
  }
  const doc = await model.create({ ...input, slug });
  return toTaxonomy(doc);
}

export async function updateTaxonomy(
  model: TaxonomyModel,
  id: string,
  input: TaxonomyInput,
): Promise<Category> {
  const doc = await model.findById(id);
  if (!doc) throw notFound();
  if (
    input.slug &&
    input.slug !== doc.slug &&
    (await model.exists({ slug: input.slug, _id: { $ne: id } }))
  ) {
    throw conflict("That slug is already used.", { slug: "Already used" });
  }
  doc.set({ ...input, slug: input.slug ?? doc.slug, image: input.image ?? undefined });
  await doc.save();

  // Keep the denormalised names/slugs on products in step.
  const isCategory = model === CategoryModel;
  await ProductModel.updateMany(isCategory ? { category: doc._id } : { brand: doc._id }, {
    $set: isCategory
      ? { categoryName: doc.name, categorySlug: doc.slug }
      : { brandName: doc.name, brandSlug: doc.slug },
  });
  return toTaxonomy(doc);
}

export async function deleteTaxonomy(model: TaxonomyModel, id: string): Promise<void> {
  const isCategory = model === CategoryModel;
  const inUse = await ProductModel.exists(isCategory ? { category: id } : { brand: id });
  if (inUse) {
    throw conflict(
      `This ${isCategory ? "category" : "brand"} still has products. Move or delete them first, or hide it instead.`,
    );
  }
  const res = await model.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw notFound();
}
