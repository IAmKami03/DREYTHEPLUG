import type { ProductDetail } from "@dtp/shared";
import { imageUrl } from "./images";
import { site } from "./site";

const CONDITION_SCHEMA: Record<ProductDetail["condition"], string> = {
  new: "https://schema.org/NewCondition",
  uk_used: "https://schema.org/UsedCondition",
  us_used: "https://schema.org/UsedCondition",
  refurbished: "https://schema.org/RefurbishedCondition",
};

const major = (minor: number) => (minor / 100).toFixed(2);

/** schema.org Product with one Offer per variant, for Google rich results. */
export function productJsonLd(product: ProductDetail, path: string) {
  const url = `${site.url}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription || product.description.slice(0, 300),
    url,
    brand: { "@type": "Brand", name: product.brand.name },
    category: product.category.name,
    sku: product.variants[0]?.sku,
    ...(product.images.length ? { image: product.images.map((i) => imageUrl(i.url, 1200)) } : {}),
    ...(product.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.ratingAvg,
            reviewCount: product.ratingCount,
          },
        }
      : {}),
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      url,
      priceCurrency: site.currency,
      price: major(v.salePrice ?? v.price),
      itemCondition: CONDITION_SCHEMA[product.condition],
      availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: site.name },
    })),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${site.url}${item.path}`,
    })),
  };
}

/** Safe to inline in a <script> tag: escapes "<" so "</script>" can't break out. */
export function jsonLdScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
