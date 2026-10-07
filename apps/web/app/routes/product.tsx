import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { CircleCheck, CircleX, MessageCircle, ShieldCheck, Truck } from "lucide-react";
import type { ProductDetail, ProductSummary, Variant } from "@dtp/shared";
import { ConditionBadge, RatingStars, SaleBadge } from "~/components/catalog/badges";
import { Breadcrumbs } from "~/components/catalog/breadcrumbs";
import { Price } from "~/components/catalog/price";
import { ProductGrid } from "~/components/catalog/product-card";
import { AddToCart } from "~/components/product/add-to-cart";
import { WishlistButton } from "~/components/product/wishlist-button";
import { Gallery } from "~/components/product/gallery";
import { Reviews } from "~/components/product/reviews";
import { SpecsTable } from "~/components/product/specs-table";
import { VariantPicker } from "~/components/product/variant-picker";
import { Container } from "~/components/ui/container";
import { trackViewItem } from "~/lib/analytics";
import { breadcrumbJsonLd, jsonLdScript, productJsonLd } from "~/lib/jsonld";
import { imageUrl } from "~/lib/images";
import { formatPrice } from "~/lib/money";
import { seo } from "~/lib/seo";
import { serverApi } from "~/lib/server-api.server";
import { site, whatsappLink } from "~/lib/site";
import { initialVariant, variantLabel } from "~/lib/variants";
import type { Route } from "./+types/product";

export async function loader({ params }: Route.LoaderArgs) {
  return serverApi<{ product: ProductDetail; related: ProductSummary[] }>(
    `/catalog/products/${params.slug}`,
  );
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };
}

export function meta({ loaderData, params }: Route.MetaArgs) {
  if (!loaderData) return seo({ title: "Product not found", noindex: true });
  const { product } = loaderData;
  const image = product.images[0];
  return seo({
    title: `${product.name} — ${formatPrice(product.minPrice)}`,
    description:
      product.shortDescription ||
      `Buy ${product.name} at Dreytheplug with ${product.warranty || "warranty"} and fast delivery.`,
    path: `/product/${params.slug}`,
    type: "product",
    ...(image ? { image: imageUrl(image.url, 1200) } : {}),
  });
}

function StockStatus({ variant }: { variant: Variant | undefined }) {
  if (!variant) return null;
  if (variant.stock <= 0) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
        <CircleX className="size-4" aria-hidden="true" /> Out of stock
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
      <CircleCheck className="size-4" aria-hidden="true" />
      {variant.stock <= 3 ? `Only ${variant.stock} left in stock` : "In stock"}
    </p>
  );
}

export default function ProductPage({ loaderData, params }: Route.ComponentProps) {
  const { product, related } = loaderData;
  // The wishlist stores card data, so build the card view of this product.
  const { images, ...rest } = product;
  const summary: ProductSummary = { ...rest, ...(images[0] ? { image: images[0] } : {}) };
  const [searchParams, setSearchParams] = useSearchParams();
  const [variant, setVariant] = useState(() =>
    initialVariant(product.variants, searchParams.get("sku")),
  );

  const selectVariant = (v: Variant) => {
    setVariant(v);
    // Keep the choice in the URL so it can be shared, without adding history entries.
    const next = new URLSearchParams(searchParams);
    next.set("sku", v.sku);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  // One view_item per product/variant shown (no-op without analytics consent).
  useEffect(() => {
    if (!variant) return;
    trackViewItem(
      {
        id: product.id,
        name: product.name,
        brand: product.brand.name,
        category: product.category.name,
        variant: variantLabel(variant),
        price: variant.salePrice ?? variant.price,
        quantity: 1,
      },
      site.currency,
    );
  }, [product, variant]);

  const path = `/product/${params.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: product.category.name, path: `/category/${product.category.slug}` },
    { name: product.name, path },
  ];
  const label = variant ? variantLabel(variant) : "";
  const whatsappMessage = `Hi Dreytheplug, I'm interested in the ${product.name}${label ? ` (${label})` : ""}: ${site.url}${path}`;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(productJsonLd(product, path)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(crumbs)) }}
      />
      <Container className="py-6 sm:py-8">
        <Breadcrumbs items={crumbs} />

        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <Gallery
            images={product.images}
            name={product.name}
            categorySlug={product.category.slug}
          />

          <div className="flex flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <ConditionBadge condition={product.condition} />
                {variant?.salePrice !== undefined && <SaleBadge />}
              </div>
              <p className="mt-3 text-sm font-medium tracking-wide text-muted uppercase">
                {product.brand.name}
              </p>
              <h1 className="mt-1 font-display text-2xl leading-tight sm:text-3xl">
                {product.name}
              </h1>
              {product.ratingCount > 0 && (
                <a href="#reviews" className="mt-2 inline-block">
                  <RatingStars rating={product.ratingAvg} count={product.ratingCount} />
                </a>
              )}
            </div>

            {variant && (
              <Price
                amount={variant.salePrice ?? variant.price}
                compareAt={variant.salePrice !== undefined ? variant.price : undefined}
                size="lg"
              />
            )}
            <StockStatus variant={variant} />
            {product.shortDescription && <p className="text-ink">{product.shortDescription}</p>}

            <VariantPicker
              variants={product.variants}
              selected={variant}
              onSelect={selectVariant}
            />

            <AddToCart key={variant?.id} product={product} variant={variant} />
            <div className="flex gap-3">
              <a
                href={whatsappLink(site.whatsappNumber, whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-primary px-4 font-semibold text-primary hover:bg-surface"
              >
                <MessageCircle className="size-5" aria-hidden="true" />
                Ask on WhatsApp
              </a>
              <WishlistButton product={summary} variant="full" />
            </div>

            <ul className="grid gap-3 rounded-[var(--radius-card)] bg-surface p-4 text-sm sm:grid-cols-2">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <strong className="block">Warranty</strong>
                  {product.warranty || "Covered by our store warranty"}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Truck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <strong className="block">Delivery</strong>
                  Nationwide delivery or in-store pickup
                </span>
              </li>
            </ul>
            {variant && <p className="text-xs text-muted">SKU: {variant.sku}</p>}
          </div>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-2">
          {product.description && (
            <section aria-labelledby="about">
              <h2 id="about" className="font-display text-xl">
                About this product
              </h2>
              <div className="mt-4 space-y-3 whitespace-pre-line text-ink">
                {product.description}
              </div>
            </section>
          )}
          {product.specs.length > 0 && (
            <section aria-labelledby="specs">
              <h2 id="specs" className="font-display text-xl">
                Specifications
              </h2>
              <div className="mt-4">
                <SpecsTable specs={product.specs} />
              </div>
            </section>
          )}
        </div>

        <section id="reviews" aria-labelledby="reviews-title" className="mt-12 scroll-mt-32">
          <h2 id="reviews-title" className="mb-6 font-display text-xl">
            Customer reviews
          </h2>
          <Reviews
            slug={product.slug}
            ratingAvg={product.ratingAvg}
            ratingCount={product.ratingCount}
          />
        </section>

        {related.length > 0 && (
          <section aria-labelledby="related" className="mt-14">
            <h2 id="related" className="mb-6 font-display text-xl">
              You may also like
            </h2>
            <ProductGrid products={related.slice(0, 4)} />
          </section>
        )}
      </Container>
    </>
  );
}
