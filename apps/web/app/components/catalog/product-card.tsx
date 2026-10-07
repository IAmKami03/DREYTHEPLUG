import { Link } from "react-router";
import type { ProductSummary } from "@dtp/shared";
import { WishlistButton } from "../product/wishlist-button";
import { ConditionBadge, RatingStars, SaleBadge } from "./badges";
import { Price } from "./price";
import { ProductImage } from "./product-image";

export function ProductCard({
  product,
  priority = false,
  headingLevel = 3,
}: {
  product: ProductSummary;
  priority?: boolean;
  /** 2 where the cards sit directly under the page's h1 (listings), 3 under a section h2. */
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const onSale = product.compareAtPrice !== undefined;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition-shadow hover:shadow-md">
      <div className="relative">
        <ProductImage
          image={product.image}
          alt={product.name}
          categorySlug={product.category.slug}
          sizes="(min-width: 1280px) 290px, (min-width: 768px) 33vw, 50vw"
          priority={priority}
        />
        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          <ConditionBadge condition={product.condition} />
          {onSale && <SaleBadge />}
        </div>
        {/* Above the stretched link so it gets its own clicks. */}
        <WishlistButton product={product} className="absolute top-2 right-2 z-10" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">
          {product.brand.name}
        </p>
        <Heading className="line-clamp-2 text-sm font-semibold text-ink sm:text-base">
          {/* Whole card is clickable via the stretched link. */}
          <Link to={`/product/${product.slug}`} className="after:absolute after:inset-0">
            {product.name}
          </Link>
        </Heading>
        {product.ratingCount > 0 && (
          <RatingStars rating={product.ratingAvg} count={product.ratingCount} />
        )}
        <div className="mt-auto pt-1">
          <Price amount={product.minPrice} compareAt={product.compareAtPrice} />
          {!product.inStock && (
            <p className="mt-1 text-xs font-semibold text-danger">Out of stock</p>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({
  products,
  priorityCount = 0,
  headingLevel,
}: {
  products: ProductSummary[];
  priorityCount?: number;
  headingLevel?: 2 | 3;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard
            product={p}
            priority={i < priorityCount}
            {...(headingLevel ? { headingLevel } : {})}
          />
        </li>
      ))}
    </ul>
  );
}
