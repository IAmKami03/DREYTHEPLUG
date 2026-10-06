import type {
  AdminProduct,
  ProductDetail,
  ProductImage,
  ProductStatus,
  ProductSummary,
  Variant,
} from "@dtp/shared";
import type { Product } from "./product.model.js";

/** A product as returned by .lean() or an aggregation. */
export type LeanProduct = Product & {
  _id: { toString(): string };
  variants: (Product["variants"][number] & { _id: { toString(): string } })[];
  createdAt: Date;
  updatedAt: Date;
};

function image(i: Product["images"][number] | undefined): ProductImage | undefined {
  if (!i?.url) return undefined;
  return {
    url: i.url,
    ...(i.publicId ? { publicId: i.publicId } : {}),
    ...(i.alt ? { alt: i.alt } : {}),
    ...(i.width ? { width: i.width } : {}),
    ...(i.height ? { height: i.height } : {}),
  };
}

export function toSummary(p: LeanProduct): ProductSummary {
  const firstImage = image(p.images?.[0]);
  return {
    id: p._id.toString(),
    slug: p.slug,
    name: p.name,
    brand: { id: p.brand.toString(), name: p.brandName, slug: p.brandSlug },
    category: { id: p.category.toString(), name: p.categoryName, slug: p.categorySlug },
    condition: p.condition,
    ...(firstImage ? { image: firstImage } : {}),
    minPrice: p.minPrice ?? 0,
    ...(p.compareAtPrice != null ? { compareAtPrice: p.compareAtPrice } : {}),
    inStock: (p.totalStock ?? 0) > 0,
    featured: Boolean(p.featured),
    ratingAvg: Math.round((p.ratingAvg ?? 0) * 10) / 10,
    ratingCount: p.ratingCount ?? 0,
  };
}

function toVariant(v: LeanProduct["variants"][number]): Variant {
  return {
    id: v._id.toString(),
    sku: v.sku,
    ...(v.storage ? { storage: v.storage } : {}),
    ...(v.ram ? { ram: v.ram } : {}),
    ...(v.colour ? { colour: v.colour } : {}),
    price: v.price,
    ...(v.salePrice != null ? { salePrice: v.salePrice } : {}),
    stock: v.stock,
    isActive: v.isActive ?? true,
  };
}

export function toDetail(p: LeanProduct): ProductDetail {
  const { image: _first, ...summary } = toSummary(p);
  return {
    ...summary,
    shortDescription: p.shortDescription ?? "",
    description: p.description ?? "",
    warranty: p.warranty ?? "",
    images: (p.images ?? []).map(image).filter((i): i is ProductImage => Boolean(i)),
    specs: (p.specs ?? []).map((s) => ({ key: s.key ?? "", value: s.value ?? "" })),
    // Customers only see variants that are on sale.
    variants: (p.variants ?? []).filter((v) => v.isActive !== false).map(toVariant),
    tags: p.tags ?? [],
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function toAdminProduct(p: LeanProduct): AdminProduct {
  return {
    ...toDetail(p),
    variants: (p.variants ?? []).map(toVariant),
    status: p.status as ProductStatus,
    totalStock: p.totalStock ?? 0,
    createdAt: p.createdAt.toISOString(),
  };
}
